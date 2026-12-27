#!/usr/bin/env bash
# ============================================================================
# sync.sh —— jdoc（doc.jeminw.cn 操作文档站）单机发布脚本
# ----------------------------------------------------------------------------
# 在【本仓根目录】运行：构建 Hugo 产物并只同步 jdoc 这一个站到服务器，
# 不依赖 server-ops 目录，也不会批量发布其它站点。
#
# 用法：
#   bash sync.sh                 # 生产构建 + 发布 + 远程 nginx -t
#   SKIP_BUILD=1 bash sync.sh   # 跳过构建，直接发布现有 public/
#   CHECK=0 bash sync.sh        # 发布后不做远程 nginx -t
#   DRY_RUN=1 bash sync.sh      # 只打印将执行的命令，不连服务器、不改动
#
# 换机 / 多机配置（可选）：
#   在本仓根放一个不入库的 sync.env（可 cp sync.env.example sync.env），
#   或直接用环境变量覆盖。优先级：命令行环境变量 > sync.env > 内置默认。
#
#   SERVER_HOST  直连地址，默认 root@jimmywong.cn（不依赖 ~/.ssh/config 别名）
#   SSH_PORT     默认 22
#   SSH_KEY      私钥路径，默认 ~/.ssh/id_rsa（存在才加 -i）
#   REMOTE_ROOT  服务器部署根，默认 /root/server
#   HUGO_BIN     hugo 可执行，留空自动在 PATH / Homebrew 里找
#   NGINX_CONF   本仓 nginx 配置真源，默认 ../jeminw/nginx.jdoc.conf
# ============================================================================
set -euo pipefail

# ---- 站点元信息（复制到其它仓时改这一段即可） ----
SITE="jdoc"
BASE_URL="https://doc.jeminw.cn/"
SRC_DIR="public"
NGINX_CONF_REL="../jeminw/nginx.jdoc.conf"

# ---- 路径：脚本所在目录即仓根，不写死 /Volumes/About ----
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$ROOT/sync.env"

log()  { printf '\n\033[1;36m== %s\033[0m\n' "$*"; }
info() { printf '%s>> %s\n' "$(printf '\033[32m')" "$*"; }
warn() { printf '%s!! %s\033[0m\n' "$(printf '\033[33m')" "$*" >&2; }
die()  { printf '\033[31m[ERROR] %s\033[0m\n' "$*" >&2; exit 1; }

# 只解析 sync.env，不 source/执行其中内容（避免特殊字符与代码执行）
env_get() {
  local key="$1" file="$2" line val
  [ -f "$file" ] || return 0
  line="$(grep -E "^[[:space:]]*${key}=" "$file" | tail -n 1 || true)"
  [ -n "$line" ] || return 0
  val="${line#*=}"
  val="${val#"${val%%[![:space:]]*}"}"
  val="${val%"${val##*[![:space:]]*}"}"
  if { [ "${val:0:1}" = '"' ] && [ "${val: -1}" = '"' ]; } || \
     { [ "${val:0:1}" = "'" ] && [ "${val: -1}" = "'" ]; }; then
    val="${val:1:${#val}-2}"
  fi
  printf '%s' "$val"
}

# cfg KEY 默认值：真实环境变量 > sync.env > 默认
cfg() {
  local key="$1" def="${2:-}" envval v
  envval="$(printenv "$key" 2>/dev/null || true)"
  if [ -n "$envval" ]; then printf '%s' "$envval"; return 0; fi
  v="$(env_get "$key" "$ENV_FILE")"
  if [ -n "$v" ]; then printf '%s' "$v"; return 0; fi
  printf '%s' "$def"
}

SERVER_HOST="$(cfg SERVER_HOST root@jimmywong.cn)"
SSH_PORT="$(cfg SSH_PORT 22)"
SSH_KEY="$(cfg SSH_KEY "$HOME/.ssh/id_rsa")"
REMOTE_ROOT="$(cfg REMOTE_ROOT /root/server)"
HUGO_BIN="$(cfg HUGO_BIN "")"
NGINX_CONF="$(cfg NGINX_CONF "$ROOT/$NGINX_CONF_REL")"
CHECK="$(cfg CHECK 1)"
SKIP_BUILD="$(cfg SKIP_BUILD 0)"
DRY_RUN="$(cfg DRY_RUN 0)"

WEBROOT="$REMOTE_ROOT/app/webroot"
REMOTE_DIR="$WEBROOT/$SITE"

# ---- ssh / rsync 选项（直连，不依赖 serv 之类的别名） ----
SSH_OPTS="-o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new"
[ -n "$SSH_PORT" ] && [ "$SSH_PORT" != "22" ] && SSH_OPTS="$SSH_OPTS -p $SSH_PORT"
[ -n "$SSH_KEY" ] && [ -f "$SSH_KEY" ] && SSH_OPTS="$SSH_OPTS -i $SSH_KEY"

run() {
  if [ "$DRY_RUN" = "1" ]; then
    printf '  [dry-run] %s\n' "$*"
  else
    "$@"
  fi
}

# ---- 1. 构建 ----
if [ "$SKIP_BUILD" != "1" ]; then
  if [ -z "$HUGO_BIN" ]; then
    HUGO_BIN="$(command -v hugo 2>/dev/null || true)"
    [ -z "$HUGO_BIN" ] && [ -x /opt/homebrew/bin/hugo ] && HUGO_BIN=/opt/homebrew/bin/hugo
  fi
  [ -n "$HUGO_BIN" ] || die "找不到 hugo，请安装（brew install hugo）或在 sync.env 设 HUGO_BIN"
  log "构建 ${SITE}（hugo production -> ${SRC_DIR}，baseURL=${BASE_URL}）"
  # 根目录单文件 hugo.toml 不会自动叠加 hugo.production.toml，需显式 --config 合并，
  # 否则生产构建的 params.appURL 仍是 hugo.toml 里的本地 localhost 地址。
  ( cd "$ROOT" && run "$HUGO_BIN" \
      --config "$ROOT/hugo.toml,$ROOT/hugo.production.toml" \
      --environment production --minify --cleanDestinationDir \
      --baseURL "$BASE_URL" --destination "$SRC_DIR" )
else
  log "SKIP_BUILD=1，跳过构建"
fi

[ -f "$ROOT/$SRC_DIR/index.html" ] || die "缺少产物 $ROOT/$SRC_DIR/index.html，先去掉 SKIP_BUILD 构建"

# ---- 1.5 统一本地产物权限 ----
# macOS 自带 /usr/bin/rsync 是 openrsync（兼容 2.6.9），不支持 rsync3 的 --chmod。
# 主题源里可能有 600 文件（如 doc-override.css），Hugo 复制后保留 600，rsync -a
# 又带到服务器，容器内 nginx worker 无权读会 403。传输前先把目录收敛 755、文件 644
# （大写 X 只给目录和已有执行位的文件加 x，不会给普通文件加执行位）。
run chmod -R u+rwX,go+rX,go-w "$ROOT/$SRC_DIR"

# ---- 2. 同步静态产物（--delete 镜像，排除 nginx.conf） ----
log "同步产物 -> $SERVER_HOST:$REMOTE_DIR/"
run rsync -az --delete --exclude='nginx.conf' \
  -e "ssh $SSH_OPTS" \
  "$ROOT/$SRC_DIR/" "$SERVER_HOST:$REMOTE_DIR/"

# 远程权限兜底：修正历史残留的 600 文件，保证容器内 nginx 可读
run ssh $SSH_OPTS "$SERVER_HOST" "chmod -R a+rX '$REMOTE_DIR'" || warn "远程 chmod 兜底失败"

# ---- 3. 同步 nginx.conf（真源在兄弟仓；缺失只警告，不阻断产物发布） ----
if [ -f "$NGINX_CONF" ]; then
  log "同步 nginx.conf -> $REMOTE_DIR/nginx.conf"
  run rsync -az -e "ssh $SSH_OPTS" \
    "$NGINX_CONF" "$SERVER_HOST:$REMOTE_DIR/nginx.conf"
  run ssh $SSH_OPTS "$SERVER_HOST" "chmod 644 '$REMOTE_DIR/nginx.conf'"
else
  warn "未找到 nginx 配置：${NGINX_CONF}（跳过 conf 上传，静态产物已发布）"
fi

# ---- 4. 远程 nginx -t 校验 ----
if [ "$CHECK" = "1" ] && [ "$DRY_RUN" != "1" ]; then
  log "远程 nginx -t 校验"
  ssh $SSH_OPTS "$SERVER_HOST" "docker run --rm \
    -v $REMOTE_DIR:/usr/share/nginx/html:ro \
    -v $REMOTE_DIR/nginx.conf:/etc/nginx/conf.d/default.conf:ro \
    nginx:alpine nginx -t 2>&1 | tail -1" || warn "nginx -t 校验未通过，请登录服务器检查"
fi

if [ "$DRY_RUN" = "1" ]; then
  info "dry-run 结束，未做任何改动"
else
  info "${SITE} 发布完成：${SERVER_HOST}:${REMOTE_DIR}"
fi
