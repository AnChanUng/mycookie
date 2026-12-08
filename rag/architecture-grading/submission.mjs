import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile, rmdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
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

// Each OS user owns a local store. The digest is an identifier, not authentication.
export async function submit({ id, answer, mode = 'direct', submissionId,
  directory = join(homedir(), '.mycookie', 'grading') }) {
  if (!['direct','example','selective'].includes(mode)) throw Error('알 수 없는 채점 방식');
  const { payload } = gradingInput(id, answer, mode === 'example');
  const fingerprint = digest(JSON.stringify([id, mode, answer]));
  const key = submissionId ?? digest(JSON.stringify([policy, payload, fingerprint]));
  if (!key.trim()) throw Error('빈 제출 ID');
  await mkdir(directory, {recursive:true, mode:0o700});
  const folder = join(directory, digest(key));
  const manifest = join(folder, 'request.json');
  const final = join(folder, 'result.json');
  try {
    await mkdir(folder,{mode:0o700});
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const request = await readRecord(manifest);
    if (request && request.fingerprint !== fingerprint) throw Error('동일 제출 ID의 문항·답안·채점 방식이 다릅니다.');
    const record = request && await readRecord(final);
    if (record) return {...record, reused:true, callsThisRequest:0};
    return {status:'pending_confirmation', submissionId:key, reused:false, callsThisRequest:0};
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
