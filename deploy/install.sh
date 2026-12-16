#!/usr/bin/env bash
# تثبيت مشروع God's Eye View أو تحديثه على السيرفر، وتشغيله على المنفذ 4173.
set -e
cd /opt
if [ -d gods-eye-view/.git ]; then
  cd gods-eye-view
  git pull --ff-only
else
  git clone --depth 1 https://github.com/bilawalsidhu/gods-eye-view.git
  cd gods-eye-view
fi

# فتحه للجميع على المنفذ 4173، وإعادة تشغيله تلقائيًا بعد أي إقلاع.
# لوحة المفاتيح (Provider Settings) تبقى معطلة للزوار.
cat > compose.override.yaml <<'EOF'
services:
  gods-eye-view:
    ports: !override
      - "4173:4173"
    restart: unless-stopped
    environment:
      - GEV_KEY_SETUP_TRUSTED_PEERS=none
EOF

# الحاوية تعمل بالمستخدم 1000، فيلزمها أن تكتب في المجلد.
chown -R 1000:1000 /opt/gods-eye-view
ufw allow 4173/tcp >/dev/null 2>&1 || true

docker compose up -d --build 2>&1 | tail -15
echo "== انتظار التشغيل =="
for i in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:4173/ || true)
  [ "$code" = 200 ] && break
  sleep 5
done
echo "HTTP: $code"
docker compose ps
docker compose logs --tail 20
