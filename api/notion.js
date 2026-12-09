const api = "https://api.notion.com/v1";

async function notion(path, method, body) {
  const response = await fetch(api + path, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.NOTION_TOKEN}`,
      "Content-Type": "application/json",
      "Notion-Version": "2022-06-28",
    },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok || data.object === "error") {
    throw new Error(data.message || "Notion 请求失败");
  }
  return data;
}

async function queryPages(databaseId, filter) {
  const pages = [];
  let cursor;
  do {
    const data = await notion(`/databases/${databaseId}/query`, "POST", {
      filter,
      start_cursor: cursor,
    });
    pages.push(...data.results);
    cursor = data.has_more ? data.next_cursor : undefined;
  } while (cursor);
  return pages;
}

function validDate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export default async function handler(req, res) {
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "不支持的请求方法" });
  }

  const databaseId = process.env.NOTION_HAIR_DB_ID;
  const databaseId = process.env.NOTION_DATABASE_ID;
  if (!process.env.NOTION_TOKEN || !databaseId) {
    return res.status(500).json({ error: "缺少 NOTION_TOKEN 或 NOTION_HAIR_DB_ID" });
    return res.status(500).json({ error: "缺少 NOTION_TOKEN 或 NOTION_DATABASE_ID" });
  }

  try {
    if (req.method === "GET") {
      const { year } = req.query;
      if (typeof year !== "string" || !/^\d{4}$/.test(year)) {
        return res.status(400).json({ error: "年份格式有误" });
      }
      const pages = await queryPages(databaseId, {
        and: [
          { property: "日期", date: { on_or_after: `${year}-01-01` } },
          { property: "日期", date: { on_or_before: `${year}-12-31` } },
        ],
      });
      const records = {};
      for (const page of pages) {
        const date = page.properties["日期"]?.date?.start?.slice(0, 10);
        if (!date) continue;
        const ketoconazole = (page.properties["酮康唑"]?.rich_text ?? [])
          .map(part => part.plain_text ?? part.text?.content ?? "")
          .join("")
          .trim();
        if (ketoconazole || !records[date]) records[date] = { ketoconazole };
      }
      return res.status(200).json(records);
    }

    let body = req.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ error: "请求体格式错误" });
      }
    }
    const { date, washed, medicated } = req.body ?? {};
    const { date, washed, medicated } = body ?? {};
    if (!validDate(date) || typeof washed !== "boolean" ||
        typeof medicated !== "boolean" || (medicated && !washed)) {
      return res.status(400).json({ error: "日期或勾选状态有误" });
    }
    const pages = await queryPages(databaseId, {
      property: "日期",
      date: { equals: date },
    });
    if (!washed) {
      for (const page of pages) await notion(`/pages/${page.id}`, "PATCH", { archived: true });
      return res.status(200).json({ success: true });
    }

    const properties = {
      "日期": { date: { start: date } },
      "酮康唑": { rich_text: medicated ? [{ text: { content: "√" } }] : [] },
    };
    if (pages.length) {
      for (const page of pages) await notion(`/pages/${page.id}`, "PATCH", { properties });
    } else {
      await notion("/pages", "POST", { parent: { database_id: databaseId }, properties });
    }
    return res.status(200).json({ success: true });
  } catch (error) {
    return res.status(502).json({ error: error.message });
  }
}
};
