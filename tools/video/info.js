// 영상 정보 읽기 — 길이, 화면 기준 가로·세로, 프레임, 바이트, 소리 여부
import { Input, BlobSource, ALL_FORMATS } from './lib/mediabunny.min.mjs';

export async function readVideoInfo(file) {
  try {
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const video = await input.getPrimaryVideoTrack();
    if (!video || !(await video.canDecode())) throw new Error('읽을 수 있는 영상 트랙이 없음');
    const stats = await video.computePacketStats(100);
    return {
      durationSec: await input.computeDuration(),
      width: video.displayWidth,   // 회전 정보를 반영한 화면 기준
      height: video.displayHeight,
      fps: Math.round(stats.averagePacketRate * 100) / 100,
      bytes: file.size,
      hasAudio: (await input.getPrimaryAudioTrack()) !== null,
    };
  } catch (e) {
    throw new Error('E01', { cause: e });
  }
}
