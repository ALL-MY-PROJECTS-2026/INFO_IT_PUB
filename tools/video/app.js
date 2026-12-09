// 화면 — 상태(파일 없음 → 정보 읽는 중 → 목표 정하기 → 줄이는 중 → 완료)와 안내 문구
import { readVideoInfo } from './info.js';
import { planBitrate } from './plan.js';
import { grabFrame } from './frame.js';

const $ = (id) => document.getElementById(id);
const MESSAGES = {
  E01: '이 영상은 이 브라우저에서 열 수 없습니다',
  E02: '원본이 이미 목표보다 작아 줄일 필요가 없습니다',
  E03: '목표 용량이 너무 작습니다. 목표 용량을 키워 주세요',
  E04: '해상도와 프레임을 낮춰도 화질 기준에 못 미칩니다. 목표 용량을 키워 주세요',
  N01: '해상도나 프레임을 낮추면 기준에 맞습니다',
  E05: '목표보다 큽니다. 목표를 조금 키우거나 해상도를 낮춰 주세요',
  E06: '줄이는 중에 멈췄습니다. 원본은 그대로입니다',
};
const mb = (b) => `${(b / 1e6).toFixed(1)}MB`;
let file = null, info = null, result = null;

function show(state) {
  $('info').hidden = !info;
  $('setup').hidden = !['목표 정하기', '완료'].includes(state);
  $('run').hidden = state !== '줄이는 중';
  $('done').hidden = state !== '완료';
  document.body.dataset.state = state;
}

function say(code) {
  $('notice').textContent = code ? MESSAGES[code] : '';
  $('notice').className = 'notice' + (code && code.startsWith('E') ? ' err' : '');
}

function currentPlan(shrink = 1) {
  const target = Number($('target').value);
  if (!(target > 0)) return null; // 숫자가 아니거나 0이면 문구 없이 단추만 막는다
  return planBitrate(info, target, $('res').value, $('fps').value, shrink);
}

function refresh() {
  const plan = currentPlan();
  say(plan?.notice);
  $('go').disabled = !plan || ['E02', 'E03', 'E04'].includes(plan.notice);
  $('plan').textContent = plan?.videoBps
    ? `영상 ${Math.round(plan.videoBps / 1000).toLocaleString()}kbps · ${plan.outWidth}×${plan.outHeight} · ${plan.fps}fps · 점 하나당 ${plan.bitsPerPixel.toFixed(3)}비트`
    : '';
}

async function load(f) {
  file = f; info = null; result = null;
  show('정보 읽는 중');
  say(null);
  try {
    info = await readVideoInfo(f);
  } catch (e) {
    console.error(e.cause ?? e); // 원래 오류는 개발자 도구 콘솔에
    say('E01');
    show('파일 없음');
    $('setup').hidden = false; $('go').disabled = true; $('plan').textContent = '';
    return;
  }
  const m = Math.floor(info.durationSec / 60), s = (info.durationSec % 60).toFixed(2).padStart(5, '0');
  $('i-dur').textContent = `${m}:${s}`;
  $('i-res').textContent = `${info.width}×${info.height}`;
  $('i-fps').textContent = `${info.fps}fps`;
  $('i-size').textContent = `${mb(info.bytes)} (${info.bytes.toLocaleString()}바이트)`;
  $('i-audio').textContent = info.hasAudio ? '있음' : '없음';
  show('목표 정하기');
  refresh();
}

// 인터넷이 끊긴 뒤에도 줄일 수 있게 페이지를 열 때 Worker를 미리 만들어 둔다(TC-09)
const makeWorker = () => {
  const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  w.onmessage = ({ data }) => { if (data.type === 'ready') document.body.dataset.worker = '준비됨'; };
  return w;
};
let worker = makeWorker();
const renew = () => { worker.terminate(); worker = makeWorker(); };

function compressOnce(plan) {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') {
        $('bar').value = data.progress;
        const spent = (performance.now() - start) / 1000;
        const left = data.progress > 0.02 ? Math.round(spent * (1 - data.progress) / data.progress) : null;
        $('left').textContent = `${Math.round(data.progress * 100)}% · ` + (left === null ? '남은 시간 계산 중' : `남은 시간 약 ${left}초`);
      } else if (data.type === 'done') {
        resolve(data);
      } else if (data.type === 'error') {
        renew();
        reject(new Error(data.message));
      }
    };
    worker.onerror = (e) => { renew(); reject(new Error(e.message)); };
    worker.postMessage({ file, plan, info });
  });
}

$('go').onclick = async () => {
  const targetBytes = Number($('target').value) * 1_000_000;
  let shrink = 1, attempt = 0;
  const start = performance.now(); // 다시 압축한 시간까지 합쳐 잰다
  show('줄이는 중');
  try {
    do {
      attempt++;
      $('bar').value = 0;
      result = await compressOnce(currentPlan(shrink));
      result.attempt = attempt;
      shrink *= (targetBytes / result.bytes) * 0.97; // 넘었으면 비트레이트를 줄여 다시
    } while (result.bytes > targetBytes && attempt < 3);
  } catch (e) {
    console.error(e);
    show('목표 정하기');
    say('E06');
    return;
  }
  result.totalSeconds = (performance.now() - start) / 1000;
  await showResult(targetBytes);
};

async function showResult(targetBytes) {
  show('완료');
  say(result.bytes > targetBytes ? 'E05' : null);
  $('result').textContent = `다 됐습니다. ${mb(result.bytes)} (${result.bytes.toLocaleString()}바이트) · 목표 ${mb(targetBytes)} · ${result.totalSeconds.toFixed(1)}초` + (result.attempt > 1 ? ` · ${result.attempt}번째에 맞춤` : '');
  const name = file.name.replace(/\.[^.]+$/, '') + `_${$('target').value}MB.mp4`;
  $('save').href = URL.createObjectURL(result.blob);
  $('save').download = name;
  $('sec').max = Math.max(0, info.durationSec - 0.2).toFixed(1);
  $('sec').value = Math.min(30, info.durationSec / 2).toFixed(1);
  await compare();
}

async function compare() {
  const sec = Number($('sec').value);
  $('sec-label').textContent = `${sec.toFixed(1)}초`;
  const [a, b] = await Promise.all([grabFrame(file, sec), grabFrame(result.blob, sec)]);
  $('f-src').replaceChildren(a);
  $('f-out').replaceChildren(b);
}
$('sec').onchange = compare;

for (const id of ['target', 'res', 'fps']) $(id).oninput = refresh;
document.querySelector('.chip').onclick = () => { $('target').value = 25; refresh(); };
$('file').onchange = () => $('file').files[0] && load($('file').files[0]);
const drop = $('drop');
drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); e.dataTransfer.files[0] && load(e.dataTransfer.files[0]); };
show('파일 없음');
