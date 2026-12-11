(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const status = $('analytics-status'), privateArea = $('analytics-private');
  const signIn = $('analytics-sign-in'), range = $('analytics-range');
  const metric = $('analytics-metric'), sort = $('analytics-sort');
  const svg = $('analytics-chart'), fmt = new Intl.NumberFormat();
  let data = null, revision = 0;
  const number = value => fmt.format(value || 0);
  const date = day => new Date(day + 'T00:00:00Z').toLocaleDateString(undefined, {month:'short',day:'numeric',timeZone:'UTC'});
  const element = (tag, value, cls) => {
    const node = document.createElement(tag);
    if (value !== undefined) node.textContent = String(value);
    if (cls) node.className = cls;
    return node;
  };
  function svgNode(tag, attrs, text) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function row(values) {
    const tr = element('tr');
    values.forEach(value => tr.append(element('td', value)));
    return tr;
  }
  function emptyRow(message, columns) {
    const tr = element('tr'), td = element('td', message); td.colSpan = columns; tr.append(td); return tr;
  }
  function renderMetrics() {
    const t = data.totals;
    const values = [['Estimated visits',t.visit],['Page views',t.view],['PDF downloads / opens',t.pdf],
      ['Worksheets created',t.create],['Word downloads',t.word],['PowerPoint downloads',t.powerpoint],['Songs started',t.song_play],['Projections started',t.project]];
    $('analytics-metrics').replaceChildren(...values.map(([label, count]) => {
      const card = element('div', undefined, 'analytics-metric');
      card.append(element('span',label),element('strong', number(count))); return card;
    }));
  }
  function chart() {
    if (!data) return;
    svg.replaceChildren();
    const key = metric.value, values = data.daily.map(day => day[key]);
    const max = Math.max(0, ...values);
    $('analytics-chart-empty').hidden = max !== 0;
    svg.hidden = max === 0;
    if (!max) return;
    const mobile = matchMedia('(max-width: 600px)').matches;
    const w = mobile ? 380 : 800, h = mobile ? 210 : 255, left = 54, right = 28, top = 18, bottom = 34;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const innerW = w-left-right, innerH = h-top-bottom;
    // A round integer y-axis with up to five intervals; a single day is centered.
    const scale = 10 ** Math.floor(Math.log10(Math.max(1, max/4)));
    const step = Math.max(1, Math.ceil(max/4/scale)*scale);
    const ceiling = Math.ceil(max/step)*step;
    const x = i => left + (values.length === 1 ? innerW/2 : i * innerW/(values.length-1));
    const y = n => top+innerH*(1-n/ceiling);
    svg.setAttribute('aria-label', metric.selectedOptions[0].textContent+' from '+data.start+' to '+data.end+'. See daily totals for exact values.');
    for (let n=0; n<=ceiling; n+=step) {
      svg.append(svgNode('line',{x1:left,x2:w-right,y1:y(n),y2:y(n),class:'chart-grid'}),
                 svgNode('text',{x:left-8,y:y(n)+4,'text-anchor':'end'},number(n)));
    }
    if (values.length > 1) svg.append(svgNode('polyline',{points:values.map((n,i)=>x(i)+','+y(n)).join(' '),class:'chart-line'}));
    if (values.length <= 90) values.forEach((n,i) => {
      const dot = svgNode('circle',{cx:x(i),cy:y(n),r:values.length>30?2:3.5,class:'chart-dot'});
      dot.append(svgNode('title',{},data.daily[i].day+': '+number(n))); svg.append(dot);
    });
    const tickCount = Math.min(mobile ? 3 : 5, values.length);
    const ticks = new Set(Array.from({length:tickCount},(_,i)=>Math.round(i*(values.length-1)/Math.max(1,tickCount-1))));
    for (const i of ticks) svg.append(svgNode('text',{x:x(i),y:h-10,'text-anchor':'middle'},date(data.daily[i].day)));
  }
  function renderTools() {
    if (!data) return;
    const key = sort.value;
    const pages = [...data.pages].sort((a,b)=>b[key]-a[key]||b.view-a.view||a.name.localeCompare(b.name));
    $('analytics-tools').replaceChildren(...(pages.length ? pages.map(p=>row([p.name,number(p.view),number(p.create),number(p.pdf),number(p.word+p.powerpoint),number(p.song_play),number(p.project)])) : [emptyRow('No tools used during this period.',7)]));
  }
  function render() {
    $('analytics-period').textContent = data.start===data.end ? data.end+' · UTC' : data.start+' – '+data.end+' · UTC';
    renderMetrics(); chart(); renderTools();
    $('analytics-daily').replaceChildren(...[...data.daily].reverse().map(d=>row([d.day,number(d.visit),number(d.view),number(d.pdf),number(d.create),number(d.song_play)])));
  }
  async function refresh() {
    const current = ++revision;
    $('analytics-refresh').disabled = true;
    status.textContent = 'Loading analytics…';
    try {
      const response = await fetch('/api/feedback/analytics?days='+encodeURIComponent(range.value), {cache:'no-store',credentials:'same-origin'});
      if (current !== revision) return;
      if (response.status === 401) {
        data = null; privateArea.hidden = true; signIn.hidden = false;
        status.textContent = 'Sign in to view website analytics.';
        return;
      }
      if (!response.ok) throw new Error('Could not load analytics. Try again.');
      const result = await response.json();
      if (current !== revision) return;
      data = result;
      render(); signIn.hidden = true; privateArea.hidden = false; status.textContent = '';
    } catch (error) {
      if (current === revision) status.textContent = error.message || 'Could not connect to the server.';
    } finally {
      if (current === revision) $('analytics-refresh').disabled = false;
    }
  }
  $('analytics-refresh').addEventListener('click', refresh);
  range.addEventListener('change', refresh);
  metric.addEventListener('change', chart);
  sort.addEventListener('change', renderTools);
  matchMedia('(max-width: 600px)').addEventListener('change', chart);
  if (location.protocol === 'file:') status.textContent = 'Open /admin/analytics on the running local server or website.';
  else refresh();
})();
