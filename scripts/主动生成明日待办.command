#!/bin/zsh
set -euo pipefail

PROJECT_DIR="/Users/kang/Documents/Flow Studio"
NODE_BIN="/Users/kang/.nvm/versions/node/v22.22.0/bin/node"

cd "$PROJECT_DIR"

normalize_energy() {
    case "${1:-}" in
        high|h|高|高精力)
            echo "high"
            ;;
        medium|mid|m|中|中度|中等|中度精力|"")
            echo "medium"
            ;;
        low|l|低|低精力)
            echo "low"
            ;;
        *)
            echo "medium"
            ;;
    esac
}

ENERGY="${1:-}"
if [[ -z "$ENERGY" ]]; then
    echo "请选择明日待办规划精力模式："
    echo "1. 高精力"
    echo "2. 中度精力（默认）"
    echo "3. 低精力"
    echo ""
    printf "输入 1/2/3 后回车："
    read -r CHOICE
    case "$CHOICE" in
        1)
            ENERGY="high"
            ;;
        3)
            ENERGY="low"
            ;;
        *)
            ENERGY="medium"
            ;;
    esac
fi

ENERGY="$(normalize_energy "$ENERGY")"

echo ""
echo "正在生成明日待办规划，精力模式：$ENERGY"
echo ""

"$NODE_BIN" scripts/plan-tomorrow-todos.mjs --energy="$ENERGY"

echo ""
echo "完成。输出目录："
echo "/Users/kang/Library/Mobile Documents/iCloud~md~obsidian/Documents/绝对唯物/AI 管理/AI 待办规划"
