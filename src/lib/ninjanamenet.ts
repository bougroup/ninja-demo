/**
 * Exact Pure-TypeScript Inference Runtime for BOU NinjaNameNet
 * ============================================================
 * Executes the genuine 2-layer, 4-head Siamese Character Transformer trained
 * on Kaggle (best checkpoint Step 190,000 · 97,280,000 synthetic pairs · Val F1 = 0.9849)
 * directly in the browser with zero server round-trips.
 */

export interface TensorMeta {
  offset: number;
  bytes: number;
  shape: number[];
}

export interface ModelManifest {
  model: string;
  step: number;
  seen_pairs: number;
  val_f1: number;
  config: {
    d_model: number;
    n_heads: number;
    n_layers: number;
    d_ff: number;
    max_len: number;
  };
  vocab: Record<string, number>;
  total_bytes: number;
  tensors: Record<string, TensorMeta>;
}

export interface MatchBreakdown {
  cosineSim: number;
  levenshteinSim: number;
  latencyMs: number;
  tokensA: string[];
  tokensB: string[];
  attentionA: number[];
  attentionB: number[];
}

interface LayerWeights {
  ln1W: Float32Array;
  ln1B: Float32Array;
  wq: Float32Array;
  wk: Float32Array;
  wv: Float32Array;
  wo: Float32Array;
  ln2W: Float32Array;
  ln2B: Float32Array;
  ffn0W: Float32Array;
  ffn0B: Float32Array;
  ffn3W: Float32Array;
  ffn3B: Float32Array;
}

function erfApprox(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1.0 / (1.0 + 0.3275911 * ax);
  const y =
    1.0 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

function gelu(x: number): number {
  return 0.5 * x * (1.0 + erfApprox(x * Math.SQRT1_2));
}

function layerNorm(
  x: Float32Array,
  T: number,
  C: number,
  w: Float32Array,
  b: Float32Array
): Float32Array {
  const out = new Float32Array(T * C);
  const eps = 1e-5;
  for (let t = 0; t < T; t++) {
    const base = t * C;
    let mean = 0;
    for (let c = 0; c < C; c++) mean += x[base + c];
    mean /= C;
    let varSum = 0;
    for (let c = 0; c < C; c++) {
      const d = x[base + c] - mean;
      varSum += d * d;
    }
    const invStd = 1.0 / Math.sqrt(varSum / C + eps);
    for (let c = 0; c < C; c++) {
      out[base + c] = (x[base + c] - mean) * invStd * w[c] + b[c];
    }
  }
  return out;
}

function linear(
  x: Float32Array,
  T: number,
  inDim: number,
  outDim: number,
  w: Float32Array,
  b: Float32Array | null
): Float32Array {
  const out = new Float32Array(T * outDim);
  for (let t = 0; t < T; t++) {
    const xOff = t * inDim;
    const oOff = t * outDim;
    for (let o = 0; o < outDim; o++) {
      const wOff = o * inDim;
      let acc = b ? b[o] : 0;
      for (let i = 0; i < inDim; i++) {
        acc += x[xOff + i] * w[wOff + i];
      }
      out[oOff + o] = acc;
    }
  }
  return out;
}

export class NinjaNameNetEngine {
  readonly manifest: ModelManifest;
  private readonly tokEmb: Float32Array;
  private readonly posPe: Float32Array;
  private readonly layers: LayerWeights[];
  private readonly lnFW: Float32Array;
  private readonly lnFB: Float32Array;
  private readonly projW: Float32Array;
  private readonly projB: Float32Array;
  private readonly dModel: number;
  private readonly nHeads: number;
  private readonly dFf: number;
  private readonly maxLen: number;
  private readonly dK: number;

  constructor(manifest: ModelManifest, buffer: ArrayBuffer) {
    this.manifest = manifest;
    const cfg = manifest.config;
    this.dModel = cfg.d_model;
    this.nHeads = cfg.n_heads;
    this.dFf = cfg.d_ff;
    this.maxLen = cfg.max_len;
    this.dK = this.dModel / this.nHeads;

    const slice = (name: string): Float32Array => {
      const meta = manifest.tensors[name];
      if (!meta) throw new Error(`Missing tensor in manifest: ${name}`);
      return new Float32Array(buffer, meta.offset, meta.bytes / 4);
    };

    this.tokEmb = slice('tok_emb.weight');
    this.posPe = slice('pos_enc.pe');
    this.lnFW = slice('ln_f.weight');
    this.lnFB = slice('ln_f.bias');
    this.projW = slice('proj.weight');
    this.projB = slice('proj.bias');

    this.layers = [];
    for (let l = 0; l < cfg.n_layers; l++) {
      const p = `blocks.${l}`;
      this.layers.push({
        ln1W: slice(`${p}.ln1.weight`),
        ln1B: slice(`${p}.ln1.bias`),
        wq: slice(`${p}.attn.w_q.weight`),
        wk: slice(`${p}.attn.w_k.weight`),
        wv: slice(`${p}.attn.w_v.weight`),
        wo: slice(`${p}.attn.w_o.weight`),
        ln2W: slice(`${p}.ln2.weight`),
        ln2B: slice(`${p}.ln2.bias`),
        ffn0W: slice(`${p}.ffn.0.weight`),
        ffn0B: slice(`${p}.ffn.0.bias`),
        ffn3W: slice(`${p}.ffn.3.weight`),
        ffn3B: slice(`${p}.ffn.3.bias`),
      });
    }
  }

  tokenize(text: string): { ids: number[]; labels: string[] } {
    const clean = text.toLowerCase().trim().replace(/\s+/g, ' ');
    const vocab = this.manifest.vocab;
    const clsId = vocab['<CLS>'] ?? 2;
    const unkId = vocab['<UNK>'] ?? 1;
    const maxChars = Math.min(clean.length, this.maxLen - 1);
    const ids = [clsId];
    const labels = ['CLS'];
    for (let i = 0; i < maxChars; i++) {
      const ch = clean[i];
      ids.push(vocab[ch] ?? unkId);
      labels.push(ch === ' ' ? '␣' : ch);
    }
    return { ids, labels };
  }

  encode(text: string): { embedding: Float32Array; tokens: string[]; charAttention: number[] } {
    const { ids, labels } = this.tokenize(text);
    const T = ids.length;
    const C = this.dModel;
    const scaleEmb = Math.sqrt(C);
    const scaleAttn = 1.0 / Math.sqrt(this.dK);

    let x = new Float32Array(T * C);
    for (let t = 0; t < T; t++) {
      const tokBase = ids[t] * C;
      const peBase = t * C;
      const xBase = t * C;
      for (let c = 0; c < C; c++) {
        x[xBase + c] = this.tokEmb[tokBase + c] * scaleEmb + this.posPe[peBase + c];
      }
    }

    let lastAttnImportance = new Float32Array(T);

    for (let l = 0; l < this.layers.length; l++) {
      const blk = this.layers[l];
      const norm1 = layerNorm(x, T, C, blk.ln1W, blk.ln1B);

      const q = linear(norm1, T, C, C, blk.wq, null);
      const k = linear(norm1, T, C, C, blk.wk, null);
      const v = linear(norm1, T, C, C, blk.wv, null);

      const context = new Float32Array(T * C);
      const scores = new Float32Array(T);
      const probs = new Float32Array(T);
      const colImportance = l === this.layers.length - 1 ? new Float32Array(T) : null;

      for (let h = 0; h < this.nHeads; h++) {
        const hOff = h * this.dK;
        for (let i = 0; i < T; i++) {
          let maxScore = -Infinity;
          const qiBase = i * C + hOff;
          for (let j = 0; j < T; j++) {
            const kjBase = j * C + hOff;
            let dot = 0;
            for (let d = 0; d < this.dK; d++) {
              dot += q[qiBase + d] * k[kjBase + d];
            }
            const s = dot * scaleAttn;
            scores[j] = s;
            if (s > maxScore) maxScore = s;
          }

          let expSum = 0;
          for (let j = 0; j < T; j++) {
            const e = Math.exp(scores[j] - maxScore);
            probs[j] = e;
            expSum += e;
          }
          const invSum = 1.0 / expSum;
          for (let j = 0; j < T; j++) {
            probs[j] *= invSum;
            if (colImportance) colImportance[j] += probs[j];
          }

          const outBase = i * C + hOff;
          for (let d = 0; d < this.dK; d++) {
            let acc = 0;
            for (let j = 0; j < T; j++) {
              acc += probs[j] * v[j * C + hOff + d];
            }
            context[outBase + d] = acc;
          }
        }
      }

      if (colImportance) {
        let maxImp = 1e-8;
        for (let j = 0; j < T; j++) {
          colImportance[j] /= this.nHeads * T;
          if (j > 0 && colImportance[j] > maxImp) maxImp = colImportance[j];
        }
        for (let j = 0; j < T; j++) {
          lastAttnImportance[j] = j === 0 ? 0 : Math.min(1, colImportance[j] / maxImp);
        }
      }

      const attnOut = linear(context, T, C, C, blk.wo, null);
      for (let i = 0; i < T * C; i++) x[i] += attnOut[i];

      const norm2 = layerNorm(x, T, C, blk.ln2W, blk.ln2B);
      const hid = linear(norm2, T, C, this.dFf, blk.ffn0W, blk.ffn0B);
      for (let i = 0; i < hid.length; i++) hid[i] = gelu(hid[i]);
      const ffnOut = linear(hid, T, this.dFf, C, blk.ffn3W, blk.ffn3B);
      for (let i = 0; i < T * C; i++) x[i] += ffnOut[i];
    }

    const xNorm = layerNorm(x, T, C, this.lnFW, this.lnFB);
    const pooled = new Float32Array(C);
    for (let t = 0; t < T; t++) {
      const base = t * C;
      for (let c = 0; c < C; c++) pooled[c] += xNorm[base + c];
    }
    for (let c = 0; c < C; c++) pooled[c] /= T;

    const emb = linear(pooled, 1, C, C, this.projW, this.projB);
    let normSq = 0;
    for (let c = 0; c < C; c++) normSq += emb[c] * emb[c];
    const invNorm = 1.0 / Math.sqrt(Math.max(normSq, 1e-24));
    for (let c = 0; c < C; c++) emb[c] *= invNorm;

    return {
      embedding: emb,
      tokens: labels,
      charAttention: Array.from(lastAttnImportance),
    };
  }

  compare(nameA: string, nameB: string): MatchBreakdown {
    const t0 = performance.now();
    const resA = this.encode(nameA);
    const resB = this.encode(nameB);
    let dot = 0;
    for (let c = 0; c < this.dModel; c++) {
      dot += resA.embedding[c] * resB.embedding[c];
    }
    const latencyMs = performance.now() - t0;
    return {
      cosineSim: Math.max(-1, Math.min(1, dot)),
      levenshteinSim: levenshteinSimilarity(nameA, nameB),
      latencyMs,
      tokensA: resA.tokens,
      tokensB: resB.tokens,
      attentionA: resA.charAttention,
      attentionB: resB.charAttention,
    };
  }
}

export function levenshteinSimilarity(aRaw: string, bRaw: string): number {
  const a = aRaw.toLowerCase().trim().replace(/\s+/g, ' ');
  const b = bRaw.toLowerCase().trim().replace(/\s+/g, ' ');
  if (!a.length && !b.length) return 1;
  if (!a.length || !b.length) return 0;

  const m = a.length;
  const n = b.length;
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return 1.0 - prev[n] / Math.max(m, n);
}

let cachedEnginePromise: Promise<NinjaNameNetEngine> | null = null;

export function loadNinjaNameNet(basePath = './assets/models'): Promise<NinjaNameNetEngine> {
  if (!cachedEnginePromise) {
    cachedEnginePromise = (async () => {
      const [manifestRes, binRes] = await Promise.all([
        fetch(`${basePath}/ninjanamenet-manifest.json`),
        fetch(`${basePath}/ninjanamenet-weights.bin`),
      ]);
      if (!manifestRes.ok || !binRes.ok) {
        throw new Error('Failed to load NinjaNameNet model weights');
      }
      const [manifest, buffer] = await Promise.all([
        manifestRes.json() as Promise<ModelManifest>,
        binRes.arrayBuffer(),
      ]);
      return new NinjaNameNetEngine(manifest, buffer);
    })();
  }
  return cachedEnginePromise;
}
