// Common Romanized Hindi phrases used in food requests.
export function normalizeFoodRequest(text) {
  let t=text.toLowerCase().trim();
  t=t.replace(/\b(kam teekha|kam tikha|halka teekha)\b/g,'mild')
    .replace(/\b(tez teekha|zyada teekha|teekha|tikha)\b/g,'spicy')
    .replace(/\b(khana|khaana|khana chahiye)\b/g,'food')
    .replace(/\b(shakahari|shakahari khana|shakahari khaana)\b/g,'vegetarian')
    .replace(/\b(moongfali|mungfali|moongphali)\s*(ke bina|bina)\b/g,'without peanut')
    .replace(/\bbina (moongfali|mungfali|moongphali)\b/g,'without peanut')
    .replace(/\b(doodh)\s*(ke bina|bina)\b/g,'without dairy')
    .replace(/\b(anda|ande)\b/g,'egg')
    .replace(/\b(ke andar|se kam)\b/g,'under')
    .replace(/(\d+)\s*under\b/g,'under $1')
    .replace(/\bdo (?=paneer|chicken|dosa|biryani|pizza|samosa|thali)/g,'two ')
    .replace(/\b(teen|char|paanch)\b/g,m=>({teen:'three',char:'four',paanch:'five'})[m])
    .replace(/\b(mujhe|chahiye|please|wala|wali)\b/g,' ')
    .replace(/\s+/g,' ').trim();
  if(/^\d+\s+/.test(t)) t='order '+t;
  else if(/^(two|three|four|five)\s+/.test(t)) t='order '+t;
  return t;
}
