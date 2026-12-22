import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { execFileSync } from 'node:child_process'
import process from 'node:process'

function deploymentVersion() {
  return {
    name: 'deployment-version',
    generateBundle() {
      let commit = process.env.GIT_COMMIT
      if (!commit) {
        try { commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() }
        catch { commit = 'unknown' }
      }
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ commit, builtAt: new Date().toISOString() }) })
    },
  }
}

// 빌드한 곳에 따라 배포 환경을 정한다.
//   production : 홈서버 운영 이미지
//   preview    : 홈서버 스테이징 이미지
//   local      : 그 밖의 로컬 빌드 · 개발 서버
function deployEnv() {
  // frontend/Dockerfile이 production · preview를 넘긴다
  if (['production', 'preview'].includes(process.env.VITE_DEPLOY_ENV)) return process.env.VITE_DEPLOY_ENV
  return 'local'
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), deploymentVersion()],
  define: {
    'import.meta.env.VITE_DEPLOY_ENV': JSON.stringify(deployEnv()),
  },
})
