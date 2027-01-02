# Codex 與 Claude Code 額度監控｜Quota Keeper

[**看介紹網站**](https://weitsenyuu.github.io/codex-claude-quota-keeper/) · [English README](README.md)

[![示意數字：光圈顯示 Codex 剩 7%，預定 14:00 重置，11:20 就回到 100%。接著是用量提前歸零的圖，以及送出前要全部通過的四項檢查。](docs/demo.zh-TW.gif)](https://weitsenyuu.github.io/codex-claude-quota-keeper/)

讓 Codex / Claude Code 的訂閱額度不再只能靠手動查看。這是獨立的 CLI 與 Agent Skill 預覽版。

- Codex：每 60 秒向 App Server 查詢最新額度，不開新對話、不呼叫模型。
- Claude Code：選用實驗性 `/usage` 查詢，每 60 秒更新。
- 看到用量下降且重置時間提前變更時，標示可能的提前重置。
- 可選用 Codex／Claude Code 自動倒數：確認新窗口未開始且週額度足夠後，送一次很小的真實模型請求。預設關閉，仍會消耗額度，可能有額外費用；不是繞過限制。

## 快速使用

```bash
python3 skills/quota-keeper/scripts/quota_keeper.py status
python3 skills/quota-keeper/scripts/quota_keeper.py watch
```

要兩種服務一起監控，使用 `watch --provider both`。每輪目標間隔 60 秒；慢速查詢或實際喚醒可能延後下一輪，避免重疊請求。要 JSON 加 `--json`。Ctrl+C 停止，不會自行安裝常駐服務。

可以直接把本 GitHub 網址交給本機 AI，請它閱讀 Skill、檢查環境、依你的需求設定。也可使用 [skills CLI](https://skills.sh/docs/cli)（安裝器需要 Node.js）：

```bash
npx skills add weitsenyuu/codex-claude-quota-keeper
```

選擇使用的 AI 工具與安裝範圍；加上 `--list` 可只查看、不安裝。也可手動複製 `skills/quota-keeper/` 至相容的 skills 目錄。安裝 Skill 不會自動啟動監控或喚醒。skills.sh 依真實使用者安裝紀錄自動建立索引，不保證立即上榜。

要讓兩家重置後自動開始倒數，可明確使用 `watch --provider both --wake`。

這是預覽版。兩家的真實重置後喚醒仍待公開版實機驗收，Claude 查詢的相容性需再確認。詳細限制請參閱英文 README。

授權：[MIT](LICENSE)。作者：[weitsenyuu](https://github.com/weitsenyuu)。
