import { watch } from 'node:fs';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile, rmdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { packet } from './packet.mjs';
import { grade, selectiveGrade, gradingInput } from './grade.mjs';

const digest = text => createHash('sha256').update(text).digest('hex');
const policy = 'architecture-v2.1';

async function readRecord(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

// The owner publishes result.json by atomic rename. Watch before the second
// read so a result published between our first read and watch setup is visible.
async function existingResult(folder, fingerprint, key, request) {
  const final = join(folder, 'result.json');
  const manifest = join(folder, 'request.json');
  async function inspect(stored) {
    if (!stored) return null;
    if (stored.fingerprint !== fingerprint) throw Error('동일 제출 ID의 문항·답안·채점 방식이 다릅니다.');
    const record = await readRecord(final);
    return record && {...record, reused:true, callsThisRequest:0};
  }
  const cached = await inspect(request);
  if (cached) return cached;
  const pending = {status:'pending_confirmation', submissionId:key, reused:false, callsThisRequest:0};
  let watcher;
  let timer;
  let wake;
  const published = new Promise(resolve => { wake = resolve; });
  try {
    try {
      watcher = watch(folder, (_event, name) => {
        if (!name || name === 'result.json') wake();
      });
      watcher.on('error', wake);
      timer = setTimeout(wake, 2500);
    } catch {
      return await inspect(await readRecord(manifest)) ?? pending;
    }
    const ready = await inspect(request ?? await readRecord(manifest));
    if (ready) return ready;
    await published;
    return await inspect(request ?? await readRecord(manifest)) ?? pending;
  } finally {
    clearTimeout(timer);
    watcher?.close();
  }
}

// Each OS user owns a local store. The digest is an identifier, not authentication.
export async function submit({ id, answer, mode = 'direct', submissionId,
  directory = join(homedir(), '.mycookie', 'grading') }) {
  if (!['direct','example','selective'].includes(mode)) throw Error('알 수 없는 채점 방식');
  const fingerprint = digest(JSON.stringify([id, mode, answer]));
  const key = submissionId ?? digest(JSON.stringify([policy, gradingInput(id, answer, mode === 'example').payload, fingerprint]));
  if (!key.trim()) throw Error('빈 제출 ID');
  const folder = join(directory, digest(key));
  const manifest = join(folder, 'request.json');
  const final = join(folder, 'result.json');
  const existing = await readRecord(manifest);
  if (existing) return existingResult(folder, fingerprint, key, existing);
  if (submissionId !== undefined && submissionId !== null) packet(id, answer, false);
  await mkdir(directory, {recursive:true, mode:0o700});
  try {
    await mkdir(folder,{mode:0o700});
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    return existingResult(folder, fingerprint, key, await readRecord(manifest));
  }
  if (!process.env.GEMINI_API_KEY) {
    // No network request has been attempted. A later submission can safely retry.
    await rmdir(folder);
    throw Error('GEMINI_API_KEY가 필요합니다.');
  }
  const save = async (path,obj) => {
    await writeFile(path+'.tmp',JSON.stringify(obj),{flag:'wx',mode:0o600});
    await rename(path+'.tmp',path);
  };
  // Claim before external dispatch. A crash with unknown billing must not replay the request.
  await save(manifest,{fingerprint, policy});
  const result = mode === 'selective' ? await selectiveGrade(id,answer) : await grade(id,answer,mode==='example');
  const record = { ...result, status:result.status ?? 'complete', submissionId:key };
  await save(final,record);
  return {...record,reused:false,callsThisRequest:result.calls?.length ?? 1};
}
