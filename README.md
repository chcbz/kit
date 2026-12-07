# Kit — 交付前，再检查一遍

[kit.chcbz.net](https://kit.chcbz.net/) 是电商、印刷和媒体交付工具的导航。单个工具保留独立地址，文件处理在浏览器中进行。

## 构建与本地预览

需要 Node.js 22 和 Python 3.11。下面的命令重建当前检出的静态站，无须服务端账号或 API 密钥。在开发副本里执行，不要把生产 webroot 用作本地测试目录。

    bash ops/build-site.sh
    python3.11 -m http.server 8080 --directory public

在本地打开 http://localhost:8080/ 。询盘和线上分析服务不属于本地静态预览，预览时不要提交真实资料。

- `tools/bulk/`：工具定义、样例和本地计算。
- `portal/`：导航模板、搜索词、静态站点地图入口及共用资源。
- `public/`：手工维护的指南、独立工具页和公开样张。构建补齐自动生成的工具页和目录。
- `ops/`：静态构建脚本及链接检查。线上部署和运行数据不在这个仓库里。

改工具时请维护其源码，不直接提交生成的 `public/tools/`。其余页面如使用第三方组件，保留各组件自带的许可证。

向 `main` 推送或发起 Pull Request 时，`Check Kit` 会在干净副本重建站点并运行工具回归。检查不部署站点，也不读取生产数据。

## 原始原型：Redirect Desk — 迁店前的重定向表体检

**买家假设**：接 WooCommerce → Shopify 迁店项目的自由职业者。对他们而言，每个新项目都是一次使用机会；对单个商家，这往往是一次性需求。因此先按项目卖检查服务，不先卖月费。

**试样品**：用浏览器打开同目录的 `index.html`，点 **Try example**，或选自己的 UTF-8 CSV。无需安装、联网、开店铺权限。保留 `preflight.js` 与页面同目录。示例输入和可交付的英文报告分别见 `example-map.csv`、`example-findings.csv`。运行 `node --test preflight.test.cjs` 可复查规则测试。

**交付边界**：这是文件内的精确路径比对，不是线上 SEO 爬虫，也不是 Shopify 导入器。记录号含表头；一行可能有多项发现。绝对 URL、查询串等留给人复核。不会推断两个冲突目标中谁是正确页面；发现清单不能当成修正后的映射表导入。默认不上传客户文件。

## 一周试单：先试有人买吗，再决定上线

1. **只找正需要交付的人**：在 Upwork 搜 `WooCommerce to Shopify migration 301 redirects`、`Shopify URL redirect mapping`。区分在招买单的项目和服务商挂出的广告。记录 10 个当前项目或正在承接迁店的服务商；找不到就先换渠道，不把无曝光当作无需求。遵守站内联系与交易规则，不群发。
2. **展示一对结果**：先给出虚构的前后对照（示例 4/5 行把 /uk-sale 和 /sale 互相指回），不索取店铺授权。有意向后，可用打码的路径子集，但要保留源与目标之间的对应关系；子集可能漏掉跨子集的链路。
3. **试报 $19/表（≤500 行且标记记录 ≤20 行）**：免费样品是自查；付费试单是人工复核标记项、合并重复项，交一份带记录号的修改清单，把需要客户决定的目标单列。不代改线上店铺、不保证自然流量、不承诺验证目标页存在。先确认文件处理授权与可用的合规交易渠道，再接单。
4. **记录而非猜测**：触达数、有效回复、愿意拿样表的数量、实付、交付花费时间。首笔实付只支持再试一轮，不代表订阅需求。若 3 个客户给了样表但都不买，问他们现有工具是否已经够用、还是需要另一种交付；不加功能掩盖问题。若根本没人回复，先换渠道或文案。以上数字是本轮试验规则，不是市场数据。

可直接改的英文报价：

> I review redirect maps before a Shopify migration. In this sample, rows 4 and 5 point back to each other. For $19, I’ll review one CSV (up to 500 rows with up to 20 flagged records) and return a row-numbered fix list, with any destination choices left for you to confirm. No store access required. Would that be useful for your current migration?
