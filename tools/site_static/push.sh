#!/usr/bin/env bash
# 把下面几样静态文件传到服务器的 /opt/wenquest/site，再从服务器上按公网域名核对（.github/workflows/site-static.yml 用）。
# 只增、只改，不删；download/files/ 里的安装包不碰。
set -euo pipefail
PATHS="download/index.html download/versions.json help/wqeda"
SEE="download/ download/versions.json help/wqeda/zh/ help/wqeda/en/ help/wqeda/media/tutorial-zh.mp4 help/wqeda/media/tutorial-en.mp4 help/wqeda/media/power-zh.mp4 help/wqeda/media/power-en.mp4 help/wqeda/media/demo-zh.mp4 help/wqeda/media/demo-en.mp4"
if [ "${SITE:-us}" = cn ]; then   # 国内站：页面在 cn/，图和教程从 help/wqeda/ 取；国际版的视频不传过去
  PATHS="download/versions.json cn/download/index.html cn/help/wqeda help/wqeda/zh/img help/wqeda/media/tutorial-cn-zh.mp4 help/wqeda/media/tutorial-cn-zh.jpg help/wqeda/media/power-cn-zh.mp4 help/wqeda/media/power-cn-zh.jpg help/wqeda/media/demo-cn-zh.mp4 help/wqeda/media/demo-cn-zh.jpg"
  SEE="download/ download/versions.json help/wqeda/zh/ help/wqeda/zh/img/zh-%E8%AE%BE%E8%AE%A1.jpg help/wqeda/media/tutorial-cn-zh.mp4 help/wqeda/media/power-cn-zh.mp4 help/wqeda/media/demo-cn-zh.mp4"
fi
test -n "$HOST" || { echo "::error::没有服务器地址"; exit 1; }
install -d -m 700 ~/.ssh
printf '%s\n' "$KEY" > ~/.ssh/id_ed25519; chmod 600 ~/.ssh/id_ed25519
if [ -n "$KNOWN" ]; then printf '%s\n' "$KNOWN" > ~/.ssh/known_hosts; else ssh-keyscan -t ed25519 "$HOST" > ~/.ssh/known_hosts; fi
cd site
for i in 1 2 3; do
  # shellcheck disable=SC2086
  rsync -rtzR --chmod=D755,F644 --partial --timeout=300 -e ssh $PATHS "deploy@$HOST:/opt/wenquest/site/" && break
  [ "$i" = 3 ] && exit 1; sleep 15
done
D=$(ssh "deploy@$HOST" 'grep -E "^SITE_DOMAIN=" /opt/wenquest/.env | tail -n1 | cut -d= -f2-')
bad=0
for u in $SEE; do
  c=$(ssh "deploy@$HOST" "curl -s -o /dev/null -w '%{http_code}' --resolve '$D:443:127.0.0.1' 'https://$D/$u'"); echo "$c /$u"
  [ "$c" = 200 ] || bad=1
done
want=$(sha256sum < download/versions.json | cut -d' ' -f1)
got=$(ssh "deploy@$HOST" "curl -s --resolve '$D:443:127.0.0.1' 'https://$D/download/versions.json' | sha256sum | cut -d' ' -f1")
[ "$want" = "$got" ] || { echo "::error::versions.json 和仓库里的不一样"; bad=1; }
exit $bad
