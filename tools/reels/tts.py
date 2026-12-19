"""한 줄의 내레이션을 음성 파일로 만든다: python3 tts.py "문장" out.mp3 [목소리] [속도]"""
import asyncio
import os
import ssl
import sys

import edge_tts
import edge_tts.communicate as communicate

# 사내 프록시처럼 인증서 묶음을 따로 쓰는 환경에서는 SSL_CERT_FILE을 따른다
if os.environ.get("SSL_CERT_FILE"):
    communicate.SSL_CTX = ssl.create_default_context(cafile=os.environ["SSL_CERT_FILE"])


async def main(text, out, voice, rate):
    await edge_tts.Communicate(text, voice, rate=rate).save(out)


args = sys.argv[1:]
asyncio.run(main(args[0], args[1], args[2] if len(args) > 2 else "ko-KR-SunHiNeural", args[3] if len(args) > 3 else "+0%"))
