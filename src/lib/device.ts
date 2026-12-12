/** Anonymous, device-local identity. Nothing here leaves the browser except an opaque random id. */
const DEVICE_KEY = 'cp_device';
const MINE_KEY = 'cp_mine';
const VOTED_KEY = 'cp_voted';

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable (private mode); features degrade gracefully */
  }
}

export function getDeviceId(): string {
  let id = read(DEVICE_KEY);
  if (!id) {
    id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Math.random()).slice(2);
    write(DEVICE_KEY, id);
  }
  return id;
}

function readList(key: string): string[] {
  try {
    const parsed = JSON.parse(read(key) || '[]');
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
function addToList(key: string, id: string) {
  const list = readList(key);
  if (!list.includes(id)) write(key, JSON.stringify([...list, id].slice(-200)));
}

export const getMyReportIds = () => readList(MINE_KEY);
export const addMyReportId = (id: string) => addToList(MINE_KEY, id);
export const getVotedIds = () => readList(VOTED_KEY);
export const addVotedId = (id: string) => addToList(VOTED_KEY, id);
