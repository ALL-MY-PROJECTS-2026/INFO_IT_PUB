// 다시 압축 — 화면이 멈추지 않게 Web Worker에서 돌린다
import { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, ALL_FORMATS } from './lib/mediabunny.min.mjs';

self.onmessage = async ({ data }) => {
  const { file, plan, info } = data;
  try {
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    const resize = plan.outWidth !== info.width || plan.outHeight !== info.height;
    // 크기는 직접 줄인다 — 한 장에 drawImage 한 번(width·height로 맡기면 4K→720p가 4K 그대로보다 세 배 느렸다)
    let ctx = null;
    const shrink = (sample) => {
      if (!ctx) {
        ctx = new OffscreenCanvas(plan.outWidth, plan.outHeight).getContext('2d');
        ctx.imageSmoothingQuality = 'low';
      }
      sample.draw(ctx, 0, 0, plan.outWidth, plan.outHeight);
      return ctx.canvas;
    };
    const conversion = await Conversion.init({
      input: new Input({ source: new BlobSource(file), formats: ALL_FORMATS }),
      output,
      video: {
        ...(resize ? { process: shrink, processedWidth: plan.outWidth, processedHeight: plan.outHeight } : {}),
        ...(plan.fps !== info.fps ? { frameRate: plan.fps } : {}),
        codec: 'avc',
        bitrate: plan.videoBps,
        forceTranscode: true,
      },
      audio: { codec: 'aac', bitrate: plan.audioBps || 128_000, forceTranscode: true },
    });
    if (!conversion.isValid) throw new Error(conversion.discardedTracks.map((t) => t.reason).join(', '));
    conversion.onProgress = (progress) => self.postMessage({ type: 'progress', progress });

    const start = performance.now();
    await conversion.execute();
    const blob = new Blob([output.target.buffer], { type: 'video/mp4' });
    self.postMessage({ type: 'done', blob, bytes: blob.size, seconds: (performance.now() - start) / 1000 });
  } catch (e) {
    self.postMessage({ type: 'error', message: String(e?.message ?? e) });
  }
};
self.postMessage({ type: 'ready' }); // 라이브러리까지 다 불러왔다는 표시
