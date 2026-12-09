// 같은 초의 화면 뽑기 — 원본과 결과를 나란히 보여 줄 때 쓴다
export function grabFrame(blob, sec) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.muted = true;
    v.preload = 'auto';
    v.src = URL.createObjectURL(blob);
    v.onloadedmetadata = () => { v.currentTime = Math.min(sec, v.duration - 0.1); };
    v.onseeked = () => {
      const c = document.createElement('canvas');
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      c.getContext('2d').drawImage(v, 0, 0);
      URL.revokeObjectURL(v.src);
      resolve(c);
    };
    v.onerror = () => reject(new Error('화면을 뽑지 못했습니다'));
  });
}
