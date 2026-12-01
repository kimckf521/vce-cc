# ATAR Hero 全站審查 — 2026-12-02

範圍：安全、正確性、效能、SEO、轉化文案。方法：逐一讀程式碼 + Supabase advisors + Vercel runtime errors + 正式站實測 + 本地 dev 驗證（手機寬度優先）。

**狀態（2026-12-03 凌晨更新）：已全部上線。** commit `8f0353d`（審查修正）＋ `7fd00e9`（停用重新託管的 VCAA PDF）已推上 `main` 並部署到 www.atarhero.com.au。只挑了這次的修改，你的 WIP（solutions-only、reader、SolutionsOnlyNotice 等）仍原封不動留在工作區、未 commit。`tsc` 通過、Vitest 全過，正式站主要頁面 200、cron/admin/proof API 未授權回 401。

---

## 一、已修正（程式碼）

### 安全（高 → 低）

| # | 問題 | 修正 | 檔案 |
|---|---|---|---|
| 1 | **付費牆繞過**：免費用戶可把任何付費題目的 `questionSetItemId` 塞進練習紀錄，再到 `/history/[id]` 看完整詳解 | POST 時逐題檢查：須 APPROVED，且（可存取該 topic 或屬於免費練習題型）；否則 403。Admin 略過 | `app/api/exam-sessions/route.ts`, `lib/practice-gate.ts` |
| 2 | **topic 無限載入繞過**：`loadMoreGroups` server action 未檢查訂閱 | 加 `canAccessTopic` 檢查 | `app/(app)/.../topics/[slug]/actions.ts` |
| 3 | **任何 ADMIN 可建立 SUPER_ADMIN 帳號**（PATCH 有限制，POST 沒有） | 建立 ADMIN/SUPER_ADMIN 僅限 SUPER_ADMIN；建立帳號寫入 audit log；500 不再回傳內部錯誤 | `app/api/admin/users/route.ts` |
| 4 | **Markdown `javascript:` 連結**：`urlTransform={(url)=>url}` 讓任何 scheme 通過 | 白名單：http(s)、mailto、相對路徑、`data:image/*` | `components/MathContent.tsx` |
| 5 | **無驗證的 admin API**：`GET /api/admin/exams`、`GET /api/admin/topics`、figure artifacts 路由 | 新增 `requireAdmin()`；artifacts 改用 `path.relative` 防目錄穿越；`role !== "ADMIN"` 改 `isAdminRole`（SUPER_ADMIN 原本被擋） | `lib/auth.ts` 等 |
| 6 | **Cron 未設 secret 時直接放行** | 改為 fail-closed + `timingSafeEqual`（已確認 Vercel production 有設 `CRON_SECRET`，cron 不會停） | `lib/cron-auth.ts`, 兩個 cron route |
| 7 | **推薦獎勵重複入帳**：兩個重疊的 cron 都讀到 `PENDING_HOLD` → 都加 creditBalance；transaction 提早 return 時仍會推 Stripe credit | 改原子 `updateMany` + status guard，未搶到就跳過；Stripe 加 `idempotencyKey` | `app/api/cron/finalize-referrals/route.ts` |
| 8 | **提現競態**：同時兩次請求會各建一筆同額 payout | 整段包進 transaction，先鎖 affiliate row | `app/api/affiliates/payouts/route.ts` |
| 9 | **信任客戶端 `Origin` header**：admin 提現通知信的連結、Stripe 付款後跳轉網址 | 改用 `request.nextUrl.origin` | payouts / checkout / billing-portal / update-payment-method / monitor-affiliates |
| 10 | **Token 外洩到 GA**：`/auth/confirm?token_hash=`、`/teachers/verify?token=` 的完整網址被 GA page_view 收走；ErrorReporter 送 `location.href` | 帶 token 的路徑不載入 GA（離開後正常載入）；錯誤回報只送 path | `components/GoogleAnalyticsGate.tsx`, `ErrorReporter.tsx` |
| 11 | **共用限流桶**：error-report（10/分）、analytics（30/分）**全站共用**一個桶 → 一個人就能讓所有人的事件被丟棄 | 改為每 IP；body 上限 16KB/8KB；欄位截斷 | `lib/rate-limit.ts` + 兩個 route |
| 12 | `check-email` 帳號枚舉：每 IP 20/分（約 2.9 萬次/天） | 5/分 + 30/小時（正常註冊只需 1–2 次；429 時註冊流程照常進行） | `app/api/auth/check-email/route.ts` |
| 13 | 內部錯誤訊息直接回傳給用戶 | checkout / billing-portal / admin users 改為通用訊息 + support 信箱 | 同上 |
| 14 | 12 個 route `await req.json()` 無保護，壞 JSON → 500 | `.catch(() => null)`，交給 Zod 回 400；`exam-complete` 加型別驗證 | 多個 route |
| 15 | 練習 `count`/`countA` 無上限 | 夾在 1–100 | `practice/session/page.tsx` |

### Stripe webhook

| 問題 | 修正 |
|---|---|
| 事件亂序：舊的 `subscription.updated` 晚到會把狀態倒回去 | `customer.subscription.*` 一律重新 `retrieve` 取當前狀態 |
| **實際資料已出錯**：舊訂閱 metadata 只有單一 `subjectSlug`，續費只更新 Methods 一列，其餘 3 科停在舊日期（例：`…NMwcWD` Methods 到 2026-10-12，其他三科停在 2026-06-12） | slug = metadata ∪ 價格方案；最後再 `updateMany` 同訂閱所有列 |
| `past_due`/`incomplete` 就把推薦標成流失（不可逆） | 只在 `canceled`/`incomplete_expired`/`unpaid` 時流失 |
| 無 `userId` metadata 時，`stripeCustomerId` 備援永遠走不到 | 修正順序，dashboard 建立的訂閱也能同步 |
| test 事件可能改到 live 資料 | `event.livemode` 與 key 模式不符 → 200 忽略 |
| 已付費用戶可重複結帳 → 重複扣款 | checkout 先查，有有效訂閱回 409「請到 profile 管理」 |

### 正確性 / SEO / 轉化
- **全站 canonical 錯誤**：root layout 設 `canonical: "/"`，所有沒自訂 canonical 的頁面都宣告自己是首頁的重複頁 → 移除，首頁自己設。
- **分享預覽**：10 個頁面（科目 hub、past papers、單卷、單題、pricing、about、teachers、FAQ…）的 `openGraph` 覆蓋掉 root 導致**沒有分享圖**，Twitter/X 卡片顯示首頁標題 → 新增 `socialMeta()` 統一補圖與標題（`lib/social-meta.ts`）。
- `/try` 有自己的標題（原本是首頁標題）。
- 帳單 email 日期固定墨爾本時區（伺服器是 UTC，早上續費會顯示前一天）。
- 「What usually comes up」把小題算成題目 → 改標示為 parts。
- VCAA 官網自 11 Nov 下線：所有「去 VCAA」連結改指 vic.gov.au 臨時頁；壞掉的 PDF 按鈕隱藏（`lib/vcaa-status.ts`，VCAA 恢復時把 `VCAA_SITE_DOWN` 改 false 即可）。
- 題目開頭殘留的抽取標籤（`Q3 preamble:`、`Module 1 … Q2:`）不再顯示（`lib/question-text.ts`）。
- 轉化：手機黏底註冊條、登入頁「免費註冊」入口、免費主題 CTA 文案、FAQ 新增 Year 11 / 術語說明、隱私政策補 GA/Google 登入/Resend、footer 加 For teachers。
- 效能：`ActivityTracker` 只在有登入 cookie 時才載入 supabase-js（匿名訪客省約 48KB gzip）；`/try` 題目改 SSR；圖片 lazy。

### 驗證後撤回的誤報
- `current_period_end` 與 apiVersion 不符 → 實際 DB 資料正確（Stripe 在 item 上有提供），不是 bug。
- 成績計算器 100% 斷崖 → 實測 90→100% 單調上升到 50，不存在。
- `PastPapersDropdown` 的「2016–2025」→ 2026 詳解尚未全上，改成 2026 反而誇大，維持原樣。

---

## 二、你批准後已執行（2026-12-02 晚）

| 項目 | 結果 | 回滾 |
|---|---|---|
| 只挑我的修改 commit + 部署 | `8f0353d`、`7fd00e9` 已上線；WIP 未動 | `git revert` |
| `REVOKE EXECUTE ON rls_auto_enable()` FROM PUBLIC/anon/authenticated | 已套用；event trigger 照常 | `GRANT EXECUTE ... TO anon, authenticated` |
| `ExamCompletion(examId)` index | 已建立 | `DROP INDEX "ExamCompletion_examId_idx"` |
| Streak 計算重做舊題 | `Attempt`/`QuestionSetAttempt` 新增 `lastAttemptedAt`（舊資料 = createdAt），設定狀態時更新；書籤不算 | 欄位保留無害 |
| `payout-proofs` bucket 改 private | 已改；證明改由 `/api/payouts/[id]/proof` 發 5 分鐘 signed URL（本人或 admin）。實測舊公開網址 400、signed URL 200 | `update storage.buckets set public=true where id='payout-proofs'` |
| 重新託管的 VCAA PDF（`exams` 43 份試卷、`solutions` 63 份 examiner report）| 程式不再連到這些副本（`isRehostedVcaaCopy`）；頁面改顯示「官方 PDF 在 VCAA 網站／臨時頁」。bucket 改 private（見下方「部署後」）| `rollback-exam-urls-2026-12-02.sql` 末段 |
| 2026 卷 `pdfUrl` → vic.gov.au 官方 PDF | 7 份全部設定（逐一確認 200）；Foundation 2023–25 也改指官方 PDF + 官方 External Assessment Report（.docx）。2026 頁面在「已考完」區塊新增「Official 2026 … paper (PDF)」按鈕 | `rollback-exam-urls-2026-12-02.sql`（70 列完整快照） |
| robots | 放行 OAI-SearchBot、ChatGPT-User、PerplexityBot、Perplexity-User（AI 搜尋引用）；GPTBot、ClaudeBot、CCBot、Google-Extended 等訓練用爬蟲仍封鎖 | 改回 `app/robots.ts` |
| 訂閱對帳 | 新 cron `/api/cron/reconcile-subscriptions`（每天墨爾本早上 6 點）：逐一向 Stripe 取最新狀態，修正 DB 的 tier/status/到期日漂移，有修正或查不到時寄信給 admin。**沒有**在 `hasActiveSubscription` 加日期檢查（避免考試季誤鎖付費學生） | 從 `vercel.json` 移除 |

### 注意
- 你的 WIP reader（`app/(reader)/.../read`、`ExamReader`）把 `exam.answerUrl` 直接當 `reportUrl` 用、`SolutionsOnlyNotice` 在單題頁收的是未過濾的 `pdfUrl`。bucket 改 private 後，這些舊 Supabase 連結會失效 → 上線前請改用 `workingPdfUrl()`。
- `extraction` bucket（2,239 個抽取用頁面圖，public）我沒動：admin 抽取工具依賴 public URL。內容也是 VCAA 試卷頁面圖，建議之後改 private + signed URL。
- 2016–2025 General/Specialist 的試卷按鈕現在隱藏（官方站下線、副本已停用），頁面會說明官方 PDF 在 VCAA 網站。VCAA 恢復後把 `VCAA_SITE_DOWN` 改 `false`，Methods 的 VCAA 連結就會回來；其他科可再補官方網址。

## 三、只有你能做的（Dashboard 設定）

1. **Supabase → Authentication → Settings（Password security）**：開啟 *Leaked password protection*。
2. **Vercel → Project → Settings → Domains**：`atarhero.com.au` → `www.atarhero.com.au` 的轉址目前是 307，改成 **308 Permanent**。
3. **Vercel → Settings → Environment Variables**：把 `STRIPE_SECRET_KEY`、`SUPABASE_SERVICE_ROLE_KEY`、`STRIPE_WEBHOOK_SECRET`、`DATABASE_URL`、`DIRECT_URL`、`RESEND_API_KEY`、`EXTRACTOR_API_KEY`、`CRON_SECRET` 改成 **Sensitive**（要刪掉重建，值不變，之後 redeploy）。
4. **Stripe → Settings → Billing → Subscriptions and emails（Revenue recovery）**：Smart Retries 約 2 週，全部失敗後 **Cancel the subscription**。原因：`past_due` 仍保有權限，若永遠停在 past_due 就等於永久免費。同一頁把 Stripe 自己的「付款失敗通知信」關掉——我們的 webhook 已經寄 `sendPaymentFailedEmail`，兩封會重複。

## 四、未處理（較大的優化，建議另開工作）
- 公開頁全部 `force-dynamic` / `no-store`：past paper 與題目頁可改 ISR（`revalidate`），首頁 TTFB 與 Vercel 成本都會明顯下降。牽涉 auth 判斷與 MarketingNav，需要獨立處理與驗證。
- KaTeX/markdown 改 server render、`resolveExam` 用 `cache()`、卡片 `content-visibility`。
- 沒有 CSP、沒有 ESLint 設定。
- 限流是 in-memory（serverless 多 instance 下效果有限）→ 長期應改 Upstash/Vercel KV。
- 倒數頁仍是 2026（等 VCAA 公布 2027 時間表再更新）。
