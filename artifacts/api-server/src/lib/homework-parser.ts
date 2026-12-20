// Parse only Classroom's English plain-text notifications. Ignore prose and attachments.
export function parseHomework(body: string, sentDay: string) {
  const lines = body.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const index = lines.findIndex(line => /^(?:(?:New|Updated) (?:assignment|question)|Due tomorrow)$/i.test(line));
  const course = lines[index - 2];
  const title = lines[index + 1];
  const link = body.match(/https:\/\/classroom\.google\.com\/c\/([\w=-]+)\/(sa|a)\/([\w=-]+)\/(?:details|submissions)\b/);
  if (index < 2 || !course || !title || !link) return null;
  const due = lines.find(line => /^Due (?!tomorrow$)/i.test(line));
  const parts = due?.match(/^Due ([a-z]{3,9}) (\d{1,2})(?:,? (20\d{2}))?(?:$|,| at )/i);
  let dueDate: string | null = null;
  if (parts) {
    const month = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ").indexOf(parts[1]!.slice(0, 3).toLowerCase());
    const day = Number(parts[2]);
    const rollover = Number(sentDay.slice(5, 7)) - (month + 1) > 6;
    const year = parts[3] ? Number(parts[3]) : Number(sentDay.slice(0, 4)) + Number(rollover);
    const date = new Date(Date.UTC(year, month, day));
    if (month >= 0 && date.getUTCMonth() === month) dueDate = date.toISOString().slice(0, 10);
  }
  const kind = /^(?:selection )?(quiz|test|project)\b(?!.*\breview\b)/i.exec(title)?.[1]?.toLowerCase() ?? "homework";
  return { title: title.slice(0, 200), subject: course.split(/\s+-\s+/)[0]!.slice(0, 80),
    dueDate, kind, sourceUrl: link[0].replace(/submissions$/, "details"), key: link[1] + ":" + link[3] };
}
