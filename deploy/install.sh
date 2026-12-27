#!/usr/bin/env bash
# تثبيت مشروع God's Eye View أو تحديثه على السيرفر، وتشغيله على المنفذ 4173.
set -e
cd /opt
git config --global --add safe.directory /opt/gods-eye-view
if [ -d gods-eye-view/.git ]; then
  cd gods-eye-view
  OLD=$(git rev-parse HEAD)
  git pull --ff-only
else
  git clone --depth 1 https://github.com/bilawalsidhu/gods-eye-view.git
  cd gods-eye-view
fi

# بوابة «جولة»: ملفاتها من هذا المستودع (يرفعها ملف النشر إلى /opt/jawla-src)،
# وصفحات «جولة» من مستودعها العام. لا يُعدَّل أي ملف من المشروع الأصلي.
CONFIG=""
rm -rf .jawla jawla.config.mjs
if [ -f /opt/jawla-src/jawla.config.mjs ]; then
  mkdir -p .jawla
  if git clone -q --depth 1 https://github.com/aszs111/jawla-web.git .jawla/web; then
    rm -rf .jawla/web/.git
    cp -r /opt/jawla-src/portal .jawla/portal
    cp /opt/jawla-src/jawla.config.mjs .
    CONFIG="--config jawla.config.mjs"
  fi
fi

# فتحه للجميع على المنفذ 4173، وإعادة تشغيله تلقائيًا بعد أي إقلاع.
# يُبنى نسخة مجمّعة (vite build) ثم يُشغَّل بـ vite preview، فتُحمَّل الصفحة
# بملفات قليلة بدل نحو 1600 ملف في وضع التطوير، وتبقى مسارات البيانات نفسها.
# لوحة المفاتيح (Provider Settings) لا تعمل في هذا الوضع.
write_override() {
cat > compose.override.yaml <<EOF
services:
  gods-eye-view:
    ports: !override
      - "4173:4173"
    restart: unless-stopped
    command: ["sh", "-c", "npx vite build $1 && exec npx vite preview --host 0.0.0.0 --port 4173 --strictPort $1"]
    environment:
      - GEV_KEY_SETUP_TRUSTED_PEERS=none
EOF
}
write_override "$CONFIG"

# الحاوية تعمل بالمستخدم 1000، فيلزمها أن تكتب في المجلد.
chown -R 1000:1000 /opt/gods-eye-view
ufw allow 4173/tcp >/dev/null 2>&1 || true

start() {
  # ‏-V: مجلد الحزم يُؤخذ من الصورة الجديدة، وإلا بقي القديم بلا الحزم المضافة وفشل البناء.
  docker compose up -d --build --force-recreate -V 2>&1 | tail -6
  echo "== انتظار التشغيل =="
  code=000
  for i in $(seq 1 60); do
    code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:4173/ || true)
    [ "$code" = 200 ] && break
    # إعادة تشغيل متكررة تعني أن البناء يفشل، فلا داعي لانتظار أطول.
    n=$(docker inspect -f '{{.RestartCount}}' "$(docker compose ps -aq gods-eye-view)" 2>/dev/null || echo 0)
    [ "${n:-0}" -ge 2 ] && break
    sleep 5
  done
  echo "HTTP: $code"
}
start
# إن لم تعمل النسخة الجديدة أو البوابة، نعود إلى ما كان يعمل قبلها.
if [ -n "$CONFIG" ]; then
  gate=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:4173/jawla/ || true)
  echo "بوابة جولة: $gate"
  [ "$gate" = 200 ] || code=000
fi
if [ "$code" != 200 ]; then
  echo "== فشل التشغيل، عودة إلى النسخة السابقة =="
  docker compose logs --tail 60 | grep -v 'dist/assets' | tail -30
  [ -n "${OLD:-}" ] && git reset -q --hard "$OLD"
  write_override ""
  chown -R 1000:1000 /opt/gods-eye-view
  start
  FAILED=1
fi
docker compose ps
docker compose logs --tail 12
[ -z "${FAILED:-}" ] || { echo "ROLLED_BACK"; exit 1; }
