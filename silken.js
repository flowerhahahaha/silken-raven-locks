const today = new Date();
  const year = today.getFullYear();
  const currentMonth = today.getMonth();
  const weekdays = ['一','二','三','四','五','六','日'];
  const dateKey = (y, m, d) => [y, String(m + 1).padStart(2, '0'), String(d).padStart(2, '0')].join('-');
  const todayKey = dateKey(year, currentMonth, today.getDate());
  const preview = location.protocol === 'file:';
  const apiUrl = '/api/notion';
  const notice = document.getElementById('notice');
  const storageKey = 'hair-calendar-preview-' + year;
  const samples = [1, 3, 5, 7].filter(day => day !== today.getDate());
  let records = Object.fromEntries(samples.map((day, index) =>
    [dateKey(year, currentMonth, day), { ketoconazole: index % 2 === 0 ? '' : '√' }]
  ));
  if (preview) {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) records = JSON.parse(saved);
    } catch {}
  } else {
    records = {};
    notice.textContent = '正在从 Notion 加载…';
  }

  const months = document.getElementById('months');
  const editor = document.getElementById('editor');
  const washed = document.getElementById('washed');
  const medicated = document.getElementById('medicated');
  const save = document.querySelector('.save');
  let activeDay;
  let ready = preview;
  document.getElementById('year').textContent = year + ' 年';

  async function request(url, options) {
    const response = await fetch(url, options);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '请求失败');
    return data;
  }

  function paint(button) {
    const date = button.dataset.date;
    const record = records[date];
    button.classList.toggle('washed', Boolean(record && !record.ketoconazole));
    button.classList.toggle('medicated', Boolean(record?.ketoconazole));
    button.setAttribute('aria-label', date + (record?.ketoconazole ? '，酮康唑' : record ? '，已洗头' : '，无记录'));
  }

  for (let month = 0; month < 12; month++) {
    const card = document.createElement('section');
    card.className = month === currentMonth ? 'month current' : 'month';
    card.id = 'month-' + month;
    const heading = document.createElement('h2');
    heading.textContent = (month + 1) + ' 月';
    const week = document.createElement('div');
    week.className = 'week';
    for (const weekday of weekdays) {
      const label = document.createElement('span');
      label.textContent = weekday;
      week.append(label);
    }
    const days = document.createElement('div');
    days.className = 'days';
    const offset = (new Date(year, month, 1).getDay() + 6) % 7;
    const lastDay = new Date(year, month + 1, 0).getDate();
    for (let index = 0; index < offset; index++) days.append(document.createElement('span'));
    for (let day = 1; day <= lastDay; day++) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'day';
      button.textContent = day;
      button.dataset.date = dateKey(year, month, day);
      if (button.dataset.date === todayKey) {
        button.classList.add('today');
        button.setAttribute('aria-current', 'date');
      }
      paint(button);
      days.append(button);
    }
    card.append(heading, week, days);
    months.append(card);
  }

  months.addEventListener('click', event => {
    const button = event.target.closest('.day');
    if (!button || !ready || save.disabled) return;
    activeDay = button;
    const date = button.dataset.date;
    const record = records[date];
    washed.checked = Boolean(record);
    medicated.checked = Boolean(record?.ketoconazole);
    const [y, m, d] = date.split('-').map(Number);
    document.getElementById('editor-date').textContent = y + ' 年 ' + m + ' 月 ' + d + ' 日';
    editor.showModal();
  });
  medicated.addEventListener('change', () => {
    if (medicated.checked) washed.checked = true;
  });
  washed.addEventListener('change', () => {
    if (!washed.checked) medicated.checked = false;
  });
  document.getElementById('cancel').addEventListener('click', () => editor.close());
  document.getElementById('record-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (save.disabled) return;
    const button = activeDay;
    const date = button.dataset.date;
    const hasWash = washed.checked;
    const useKetoconazole = medicated.checked;
    save.disabled = true;
    try {
      if (!preview) {
        await request(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ date, washed: hasWash, medicated: useKetoconazole }),
        });
      }
      if (hasWash) records[date] = { ketoconazole: useKetoconazole ? '√' : '' };
      else delete records[date];
      paint(button);
      editor.close();
      if (preview) localStorage.setItem(storageKey, JSON.stringify(records));
      else notice.textContent = '已保存到 Notion';
    } catch (error) {
      if (preview) notice.textContent = '当前浏览器无法保存预览记录，刷新后会恢复示例。';
      else if (editor.open) alert('保存失败：' + error.message);
      else notice.textContent = '保存失败：' + error.message;
    } finally {
      save.disabled = false;
    }
  });

  async function loadRecords() {
    try {
      records = await request(apiUrl + '?year=' + year);
      months.querySelectorAll('.day').forEach(paint);
      notice.textContent = '';
      ready = true;
    } catch (error) {
      notice.textContent = '加载失败：' + error.message;
    }
  }

  if (!preview) loadRecords();

  const jumpToMonth = () => document.getElementById('month-' + currentMonth).scrollIntoView({ block: 'start' });
  document.getElementById('jump').addEventListener('click', jumpToMonth);
  if (matchMedia('(max-width: 600px)').matches) requestAnimationFrame(jumpToMonth);
