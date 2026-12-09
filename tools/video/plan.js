// 목표 용량으로 비트레이트를 계산한다 — 영상 없이 숫자만으로 (2편 계산, 3편 오류·안내 정의)
export const MIN_BPP = 0.04;      // 점 하나당 비트 기준
export const AUDIO_BPS = 128_000; // 소리 몫
export const SAFETY = 0.95;       // 5% 남겨 두기

// 짧은 변을 1080·720에 맞춘다. 원본이 더 작으면 그대로
export function scaleTo(width, height, resolution) {
  const short = Math.min(width, height);
  const want = { '1080p': 1080, '720p': 720 }[resolution] ?? short;
  if (want >= short) return { outWidth: width, outHeight: height };
  const even = (n) => Math.round(n / 2) * 2;
  const k = want / short;
  return width <= height
    ? { outWidth: want, outHeight: even(height * k) }
    : { outWidth: even(width * k), outHeight: want };
}

export function planBitrate(info, targetMB, resolution = '원본', frameRate = '원본', shrink = 1) {
  const targetBytes = targetMB * 1_000_000;
  if (info.bytes <= targetBytes) return { notice: 'E02' };

  const perSec = ((targetBytes * 8) / info.durationSec) * SAFETY;
  const audioBps = info.hasAudio ? AUDIO_BPS : 0;
  const videoBps = Math.floor((perSec - audioBps) * shrink);
  if (videoBps <= 0) return { notice: 'E03' };

  const fps = frameRate === '30' ? Math.min(30, info.fps) : info.fps;
  const { outWidth, outHeight } = scaleTo(info.width, info.height, resolution);
  const bitsPerPixel = videoBps / (outWidth * outHeight * fps);

  let notice = null;
  if (bitsPerPixel < MIN_BPP) {
    const low = scaleTo(info.width, info.height, '720p');
    const lowBpp = videoBps / (low.outWidth * low.outHeight * Math.min(30, info.fps));
    notice = lowBpp < MIN_BPP ? 'E04' : 'N01';
  }
  return { videoBps, audioBps, outWidth, outHeight, fps, bitsPerPixel, notice };
}
