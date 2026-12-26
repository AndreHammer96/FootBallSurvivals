import { CHARACTERS } from '../data/characters.js';
import { META, MAX_ENCHANT, costOf, spent, describe } from '../data/meta.js';
import { MAPS } from '../data/maps.js';
import { SKILLS, SKILL_ICONS } from '../data/skills.js';
import { STORIES } from '../data/stories.js';
import { COVENANTS, combine } from '../data/covenants.js';
import { RARITIES } from '../data/upgrades.js';
import { QUESTS, CATEGORIES } from '../quests/QuestManager.js';
import { SKINS } from '../data/skins.js';
import { MapManager } from '../maps/MapManager.js';
import { MAP_INFO } from '../data/mapInfo.js';
import { TAB_HELP } from '../data/tabHelp.js';
import { drawHero } from './HeroArt.js';
import { t, isEnglish, setLanguage, translatePage } from './i18n.js';

const clock = s => `${String(s / 60 | 0).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
function el(tag, className = '', text = '', ...kids) {
  const node = document.createElement(tag);
  node.className = className; node.textContent = text;
  if (kids.length) node.append(...kids);
  return node;
}

export class MenuUI {
  tab = null;
  constructor({ getMap, setup, play, quests, save, panel, stage, hero, heroName, onMap, onChange }) {
    Object.assign(this, { getMap, setup, play, quests, save, panel, stage, hero, heroName, onMap, onChange });
  }
  toggle(tab) { this.refundArmed = false; this.tab = this.tab === tab ? null : tab; this.view = null; this.render(); }
  button(label, action, disabled = false) {
    const b = el('button', '', t(label));
    b.disabled = disabled;
    b.onclick = () => { action(); this.onChange(); this.render(); };
    return b;
  }
  row(text, label, action, disabled) {
    const row = el('div', 'row', '', el('span', '', t(text)));
    if (label) row.append(this.button(label, action, disabled));
    return row;
  }
  characters() {
    const d = this.save.data, id = this.view || d.character, c = CHARACTERS[id], skill = SKILLS[c.startSkill];
    const owned = d.owned.includes(id), using = d.character === id;
    const art = el('canvas'); drawHero(art, this.dressed(id));
    const info = el('div', 'info', '',
      el('h2', '', c.name), el('p', '', STORIES[id][isEnglish() ? 1 : 0]),
      el('div', 'power', '', el('span', 'orb', SKILL_ICONS[c.startSkill]),
        el('div', '', '', el('b', '', t(skill.name)), el('small', '', t(skill.text)))),
      el('small', '', t(`${c.role}. HP ${c.hp}, velocidade ${c.speed}, dano ${c.damage}`)),
      el('small', '', c.passive[isEnglish() ? 1 : 0]),
      el('small', '', t(`Moedas: ${d.coins}`)),
      this.button(using ? 'Em campo' : owned ? 'Escalar' : `Contratar (${c.price})`,
        () => this.save.pickCharacter(id, c.price), using || (!owned && d.coins < c.price)));
    const grid = el('div', 'grid', '', ...Object.entries(CHARACTERS).map(([key, hero]) => {
      const tile = el('button', `tile${key === id ? ' on' : ''}${d.owned.includes(key) ? '' : ' locked'}`);
      const face = el('canvas'); drawHero(face, hero); tile.append(face); tile.title = hero.name;
      tile.onclick = () => { this.view = key; this.render(); };
      return tile;
    }));
    const worn = d.equipped?.[id] || null;
    const skins = el('div', 'grid', '', ...[null, ...Object.keys(SKINS)].map(skin => {
      const open = !skin || d.skins?.includes(skin);
      const tile = el('button', `tile${skin === worn ? ' on' : ''}${open ? '' : ' locked'}`);
      const face = el('canvas'); drawHero(face, this.dressed(id, skin)); tile.append(face);
      tile.title = skin ? SKINS[skin].name[isEnglish() ? 1 : 0] : c.name; tile.disabled = !open;
      tile.onclick = () => { d.equipped[id] = skin; this.save.write(); this.render(); };
      return tile;
    }));
    return el('div', 'sheet', '', art, info, el('div', '', '', grid, el('h3', '', 'Skins'), skins, el('small', '', t('Skins são liberadas por Quests'))));
  }
  dressed(id, skin = this.save.data.equipped?.[id]) {
    const c = CHARACTERS[id];
    return skin && SKINS[skin] ? { ...c, colors: { ...c.colors, ...SKINS[skin].colors } } : c;
  }
  questRows() {
    const lang = isEnglish() ? 1 : 0;
    const d = this.save.data;
    const categories = [
      { id: 'all', label: lang ? 'All' : 'Todas', icon: '☷', cats: null, color: 'gold' },
      { id: 'maps', label: lang ? 'Maps' : 'Mapas', icon: '⚽', cats: ['mission'], color: 'green' },
      { id: 'characters', label: lang ? 'Characters' : 'Personagens', icon: '👕', cats: ['wizards'], color: 'purple' },
      { id: 'powers', label: lang ? 'Powers' : 'Poderes', icon: '💥', cats: ['spells'], color: 'red' },
      { id: 'achievements', label: lang ? 'Achievements' : 'Conquistas', icon: '★', cats: ['outfits', 'scrolls', 'ascension', 'misc'], color: 'blue' }
    ];
    this.questFilter ||= 'all';
    const active = categories.find(c => c.id === this.questFilter) || categories[0];
    const doneCount = QUESTS.filter(q => this.quests.done(q.id)).length;
    const total = QUESTS.length;
    const pct = total ? Math.round(doneCount / total * 100) : 0;
    const reward = r => {
      if (r.coins) return `🪙 ${r.coins}`;
      if (r.character) return `👤 ${CHARACTERS[r.character]?.name || r.character}`;
      if (r.skin) return `🎨 ${SKINS[r.skin]?.name[lang] || r.skin}`;
      if (r.difficulty) return `🏆 ${lang ? 'Legend difficulty' : 'Dificuldade Lenda'}`;
      if (r.title) return `🏅 ${r.title[lang]}`;
      return lang ? 'Special reward' : 'Recompensa especial';
    };
    const root = el('section', 'quests-screen');
    const heading = el('header', 'quests-heading', '',
      el('div', 'quests-heading-title', '',
        el('span', 'quests-laurel', '❧'),
        el('h1', '', lang ? 'MISSIONS' : 'Missões'),
        el('span', 'quests-laurel', '❧')),
      el('p', '', lang ? 'Complete missions, earn rewards and progress in the game!' : 'Complete missões, ganhe recompensas e evolua no jogo!'),
      el('div', 'quests-overall', '',
        el('div', 'quests-trophy', '🏆'),
        el('div', 'quests-overall-info', '',
          el('strong', '', lang ? 'Overall progress' : 'Progresso Geral'),
          el('b', '', `${doneCount} / ${total}`),
          el('div', 'quests-overall-track', '', el('i', '', ''))),
        el('div', 'quests-chest', '🎁')));
    heading.querySelector('.quests-overall-track i').style.width = `${pct}%`;
    root.append(heading);
    const filters = el('nav', 'quests-filters');
    for (const category of categories) {
      const button = el('button', `quests-filter${category.id === active.id ? ' active' : ''}`, '',
        el('span', '', category.icon), el('span', '', category.label));
      button.type = 'button';
      button.onclick = () => { this.questFilter = category.id; this.render(); };
      filters.append(button);
    }
    root.append(filters);
    const body = el('div', 'quests-body');
    const heroAside = el('aside', 'quests-mascot');
    const heroCanvas = el('canvas', 'quests-hero-art');
    const character = CHARACTERS[d.character] || Object.values(CHARACTERS)[0];
    drawHero(heroCanvas, this.dressed(d.character));
    heroAside.append(heroCanvas, el('div', 'quests-mascot-caption', character.name));
    const list = el('div', 'quests-list');
    const selectedQuests = active.cats ? QUESTS.filter(q => active.cats.includes(q.cat)) : QUESTS;
    const grouped = active.cats ? [[active, selectedQuests]] :
      Object.entries(CATEGORIES).map(([cat, name]) => [{ id: cat, label: name[lang], color: ({mission:'green',wizards:'purple',spells:'red',outfits:'blue',scrolls:'blue',ascension:'gold',misc:'blue'})[cat] || 'blue' },
        QUESTS.filter(q => q.cat === cat)]).filter(([, items]) => items.length);
    for (const [category, items] of grouped) {
      if (!items.length) continue;
      const section = el('section', `quests-category quests-${category.color || 'blue'}`);
      const banner = el('div', 'quests-category-banner', '',
        el('span', '', category.icon || (category.id === 'mission' ? '⚽' : category.id === 'wizards' ? '👕' : category.id === 'spells' ? '💥' : '★')),
        el('strong', '', category.label || category.name?.[lang] || category.id));
      section.append(banner);
      const card = el('div', 'quests-category-card');
      for (const q of items) {
        const state = this.quests.state(q);
        const progress = Math.floor(this.quests.progress(q));
        const complete = state === 'done';
        const locked = state === 'locked';
        const percent = Math.max(0, Math.min(100, q.target ? progress / q.target * 100 : 0));
        const row = el('article', `quests-item${complete ? ' completed' : ''}${locked ? ' locked' : ''}`);
        const status = el('span', 'quests-status', complete ? '✓' : locked ? '🔒' : q.icon);
        const details = el('div', 'quests-item-details', '',
          el('strong', '', q.name[lang]),
          el('span', '', `${q.text[lang]}${q.text[lang].endsWith('.') ? '' : '.'}`));
        const track = el('div', 'quests-progress-track');
        const fill = el('i'); fill.style.width = `${percent}%`; track.append(fill);
        const progressText = el('b', 'quests-progress-text', `${progress} / ${q.target}`);
        const rewardBox = el('div', 'quests-reward', '', el('span', '', '🪙'), el('strong', '', reward(q.reward).replace(/^🪙 /, '')));
        if (!q.reward.coins) rewardBox.firstChild.textContent = '🎁';
        row.append(status, details, el('div', 'quests-progress-wrap', '', track, progressText), rewardBox);
        if (complete) row.append(el('span', 'quests-claimed', '✓'));
        card.append(row);
      }
      section.append(card);
      list.append(section);
    }
    body.append(heroAside, list);
    root.append(body);
    if (d.questLog.length) {
      const history = el('details', 'quests-history');
      history.append(el('summary', '', lang ? `Recent completions (${d.questLog.length})` : `Missões concluídas (${d.questLog.length})`));
      const historyItems = d.questLog.slice(-5).reverse().map(h => {
        const quest = QUESTS.find(q => q.id === h.id);
        return el('div', 'quests-history-item', '', el('span', '', '✓'), el('strong', '', quest?.name[lang] || h.id), el('small', '', h.date));
      });
      history.append(...historyItems);
      root.append(history);
    }
    return [root];
  }

  extras() {
    const d = this.save.data, lang = isEnglish() ? 1 : 0;
    if (this.tab === 'covenants') {
      const activeIds = d.covenants || [];
      const mods = combine(activeIds);
      const root = el('section', 'covenants-screen');
      const title = lang ? 'Covenants' : 'Covenants';
      const subtitle = lang
        ? 'Activate challenges to increase difficulty and your rewards!'
        : 'Ative desafios para aumentar a dificuldade e suas recompensas!';
      root.append(el('header', 'covenants-heading', '',
        el('h1', '', `⚜ ${title} ⚜`),
        el('p', '', subtitle)));
      root.append(el('div', 'covenants-summary', '',
        el('span', '', `${lang ? 'Difficulty' : 'Dificuldade'}: `, el('b', '', `+${mods.level}`)),
        el('span', '', `${lang ? 'Coin multiplier' : 'Multiplicador de moedas'}: `, el('b', '', `x${mods.reward.toFixed(2)}`)),
        el('span', '', `${lang ? 'Active' : 'Ativos'}: `, el('b', '', `${activeIds.length}/${COVENANTS.length}`))));
      const list = el('div', 'covenants-list');
      const colors = ['#f4c83e','#8bd66b','#f4c83e','#55c9ff','#f4c83e','#f4c83e','#a9b8d3','#a9b8d3','#f45a5a','#c18cff'];
      for (const [index, c] of COVENANTS.entries()) {
        const on = activeIds.includes(c.id);
        const locked = (d.counters?.wins || 0) < (c.wins || 0);
        const item = el('article', `covenant-item${locked ? ' locked' : ''}`);
        const icon = el('div', 'covenant-icon', c.icon);
        icon.style.setProperty('--covenant-color', colors[index % colors.length]);
        const name = el('div', 'covenant-name', '',
          document.createTextNode(c.name[lang]),
          el('small', 'covenant-desc', locked
            ? `${c.text[lang]} · ${lang ? `Unlock after ${c.wins} win(s)` : `Desbloqueia após ${c.wins} vitória(s)`}`
            : c.text[lang]));
        const level = el('div', 'covenant-level', `⚔ +${c.level}`);
        const reward = el('div', 'covenant-reward', `🪙 x${c.reward.toFixed(2)}`);
        const toggle = el('button', `covenant-switch${on ? ' active' : ''}`);
        toggle.type = 'button';
        toggle.title = on ? (lang ? 'Disable covenant' : 'Desativar covenant') : (lang ? 'Enable covenant' : 'Ativar covenant');
        toggle.setAttribute('aria-label', toggle.title);
        toggle.setAttribute('aria-pressed', String(on));
        toggle.disabled = locked;
        toggle.onclick = () => {
          d.covenants = on ? activeIds.filter(x => x !== c.id) : [...activeIds, c.id];
          this.save.write(); this.onChange(); this.render();
        };
        item.append(icon, name, level, reward, toggle);
        list.append(item);
      }
      root.append(list);
      return [root];
    }
    if (this.tab === 'skills') return Object.values(SKILLS).map(s => {
      const open = !s.quest || this.quests.done(s.quest);
      return this.row(`${open ? s.icon : '🔒'} ${t(s.name)}: ${t(s.text)}${open ? '' : ` (Quest: ${QUESTS.find(q => q.id === s.quest).name[lang]})`}`);
    });
    return [this.row(`Skins: ${d.skins.length}/${Object.keys(SKINS).length}. Quests: ${d.questLog.length}/${QUESTS.length}. ${lang ? 'Elements' : 'Elementos'}: ${d.usedElements?.length || 0}/5`),
      this.row(`${lang ? 'Rarities' : 'Raridades'}: ${RARITIES.map(r => r.name[lang]).join(', ')}`),
      ...d.owned.map(id => this.row(CHARACTERS[id].name))];
  }
  /** Miniatura feita com o próprio desenho do campo. */
  preview(id) {
    const map = MAPS[id], canvas = el('canvas', 'thumb'), ctx = canvas.getContext('2d');
    canvas.width = 360; canvas.height = 220;
    const w = map.width + 80, h = w * 220 / 360, view = { x: -40, y: (map.height - h) / 2, w, h };
    ctx.scale?.(360 / w, 360 / w); ctx.translate?.(-view.x, -view.y);
    new MapManager(map).draw(ctx, view, 0);
    return canvas;
  }
  maps() {
    const d = this.save.data, lang = isEnglish() ? 1 : 0, chosen = this.getMap(), id = this.view || chosen;
    const stars = n => el('span', 'stars', '★'.repeat(n) + '☆'.repeat(3 - n));
    const cards = Object.entries(MAPS).map(([key, m]) => {
      const open = d.unlocked.includes(key);
      const card = el('button', `mapcard${key === id ? ' on' : ''}${open ? '' : ' locked'}`, '', this.preview(key),
        el('b', '', `${open ? '' : '🔒 '}${key === chosen ? '✔ ' : ''}${t(m.name)}`), stars(MAP_INFO[key].stars),
        el('small', '', open ? '' : lang ? 'Beat the previous map' : 'Vença o mapa anterior'));
      card.onclick = () => { this.view = key; this.render(); };
      return card;
    });
    const m = MAPS[id], info = MAP_INFO[id], open = d.unlocked.includes(id), extra = Math.round((m.power - 1) * 100);
    const fact = (title, value) => el('div', '', '', el('small', '', title), el('b', '', value));
    const detail = el('div', 'detail', '', el('h2', '', t(m.name)), this.preview(id), el('p', '', info.text[lang]),
      el('div', 'facts', '', fact(lang ? 'Difficulty' : 'Dificuldade', '★'.repeat(info.stars)),
        fact(lang ? 'Size' : 'Tamanho', info.size[lang]), fact(lang ? 'Ground' : 'Terreno', info.ground[lang])),
      el('p', '', lang ? '🟤 Mud slows everyone; rocks block the way.' : '🟤 O barro deixa todos lentos e as pedras bloqueiam.'),
      el('p', '', extra ? `💪 ${lang ? `Enemies ${extra}% tougher` : `Inimigos ${extra}% mais resistentes`}` : lang ? '💪 Standard enemies' : '💪 Inimigos no padrão'),
      this.button(open ? '▶ Selecionar' : 'bloqueado', () => { this.onMap(id); this.tab = null; }, !open));
    const art = el('canvas', 'mascot'); drawHero(art, this.dressed(d.character));
    return el('div', 'mapsheet', '', art, el('div', 'mapgrid', '', ...cards), detail);
  }
  settings() {
    const s = this.save.data.settings;
    const lang = s.language === 'en' ? 1 : 0;
    const labels = lang ? {
      audio: 'Audio', graphics: 'Graphics', controls: 'Controls',
      gameplay: 'Gameplay', language: 'Language', about: 'About',
      title: 'Settings', subtitle: 'Make the game yours!',
      music: 'Music volume', sfx: 'Sound effects', quality: 'Graphics quality',
      high: 'High', low: 'Low · weak devices',
      action: 'Action / kick key', joystick: 'Joystick position',
      left: 'Left', right: 'Right', portuguese: 'Português', english: 'English',
      reset: 'Restore defaults', applied: 'Settings are saved automatically',
      movement: 'Movement', moveText: 'WASD or arrow keys',
      run: 'Run', runText: 'Shift', pause: 'Pause', pauseText: 'Esc or P',
      version: 'Football Survivors', aboutText: 'A football-themed survival game.',
      audioHint: 'Adjust music and sound effect volume.',
      graphicsHint: 'Choose the visual quality that best fits your device.',
      controlsHint: 'Configure the action key and virtual joystick position.',
      gameplayHint: 'Keyboard shortcuts used during a match.',
      languageHint: 'Choose the language used by the interface.',
      aboutHint: 'Project information'
    } : {
      audio: 'Áudio', graphics: 'Gráficos', controls: 'Controles',
      gameplay: 'Jogabilidade', language: 'Idioma', about: 'Sobre',
      title: 'Configurações', subtitle: 'Ajuste o jogo do seu jeito!',
      music: 'Música', sfx: 'Efeitos sonoros', quality: 'Qualidade gráfica',
      high: 'Alta', low: 'Baixa · celular fraco',
      action: 'Tecla de ação / chute', joystick: 'Posição do joystick',
      left: 'À esquerda', right: 'À direita', portuguese: 'Português', english: 'English',
      reset: 'Restaurar padrões', applied: 'As configurações são salvas automaticamente',
      movement: 'Movimentação', moveText: 'WASD ou teclas direcionais',
      run: 'Correr', runText: 'Shift', pause: 'Pausar', pauseText: 'Esc ou P',
      version: 'Football Survivors', aboutText: 'Um jogo de sobrevivência com temática de futebol.',
      audioHint: 'Ajuste o volume da música e dos efeitos sonoros.',
      graphicsHint: 'Escolha a qualidade visual mais adequada ao seu dispositivo.',
      controlsHint: 'Configure a tecla de ação e a posição do joystick virtual.',
      gameplayHint: 'Atalhos de teclado utilizados durante uma partida.',
      languageHint: 'Escolha o idioma utilizado pela interface.',
      aboutHint: 'Informações do projeto'
    };
    const sections = [
      ['audio', '🔊', labels.audio], ['graphics', '🖥️', labels.graphics],
      ['controls', '🎮', labels.controls], ['gameplay', '⚙️', labels.gameplay],
      ['language', '🌐', labels.language], ['about', 'ⓘ', labels.about]
    ];
    this.settingsSection ||= 'audio';
    if (!sections.some(([id]) => id === this.settingsSection)) this.settingsSection = 'audio';
    const root = el('section', 'settings-screen');
    const heading = el('header', 'settings-heading', '',
      el('div', 'settings-heading-icon', '⚙'),
      el('div', '', '', el('h1', '', labels.title), el('p', '', labels.subtitle)),
      el('div', 'settings-heading-ball', '⚽'));
    root.append(heading);
    const shell = el('div', 'settings-shell');
    const sidebar = el('nav', 'settings-sidebar');
    const content = el('main', 'settings-content');
    const active = sections.find(([id]) => id === this.settingsSection);
    for (const [id, icon, title] of sections) {
      const item = el('button', `settings-category${id === this.settingsSection ? ' active' : ''}`,
        '', el('span', 'settings-category-icon', icon), el('span', '', title));
      item.type = 'button';
      item.onclick = () => { this.settingsSection = id; this.render(); };
      sidebar.append(item);
    }
    const sectionHead = el('div', 'settings-section-head', '',
      el('div', 'settings-section-symbol', active[1]),
      el('div', '', '', el('h2', '', active[2]), el('p', '', labels[`${this.settingsSection}Hint`])));
    content.append(sectionHead);
    const group = el('div', 'settings-options');
    const persist = () => { this.save.write(); this.onChange(); };
    const addVolume = (key, title, icon) => {
      const row = el('div', 'settings-option settings-volume');
      const info = el('div', 'settings-option-label', '', el('span', 'settings-option-icon', icon),
        el('strong', '', title));
      const range = el('input', 'settings-range');
      range.type = 'range'; range.min = '0'; range.max = '100'; range.step = '5';
      range.value = String(Math.round((s[key] || 0) * 100));
      const value = el('output', 'settings-value', `${range.value}%`);
      range.addEventListener('input', () => {
        s[key] = Number(range.value) / 100;
        value.textContent = `${range.value}%`;
        persist();
      });
      row.append(info, range, value);
      group.append(row);
    };
    const addChoice = (title, icon, choices, current, onSelect) => {
      const row = el('div', 'settings-option settings-choice-row');
      row.append(el('div', 'settings-option-label', '', el('span', 'settings-option-icon', icon), el('strong', '', title)));
      const choicesWrap = el('div', 'settings-choice-group');
      for (const [value, text] of choices) {
        const btn = el('button', `settings-choice${value === current ? ' selected' : ''}`, text);
        btn.type = 'button'; btn.onclick = () => { onSelect(value); this.render(); };
        choicesWrap.append(btn);
      }
      row.append(choicesWrap); group.append(row);
    };
    if (this.settingsSection === 'audio') {
      addVolume('music', labels.music, '♫');
      addVolume('sfx', labels.sfx, '✹');
      group.append(el('p', 'settings-footnote', '♪  ' + labels.applied));
    } else if (this.settingsSection === 'graphics') {
      addChoice(labels.quality, '▣', [['alta', labels.high], ['baixa', labels.low]],
        s.quality, value => { s.quality = value; persist(); });
      group.append(el('p', 'settings-footnote', lang
        ? 'Lower quality can improve performance on older devices.'
        : 'A qualidade baixa pode melhorar o desempenho em dispositivos mais modestos.'));
    } else if (this.settingsSection === 'controls') {
      addChoice(labels.action, '⚽', [['Space', 'Espaço'], ['KeyE', 'E'], ['KeyF', 'F']],
        s.actionKey, value => { s.actionKey = value; persist(); });
      addChoice(labels.joystick, '✥', [['left', labels.left], ['right', labels.right]],
        s.joySide, value => { s.joySide = value; persist(); });
    } else if (this.settingsSection === 'gameplay') {
      const shortcuts = [
        ['↔', labels.movement, labels.moveText],
        ['➜', labels.run, labels.runText],
        ['Ⅱ', labels.pause, labels.pauseText]
      ];
      for (const [icon, title, value] of shortcuts) {
        group.append(el('div', 'settings-option settings-shortcut', '',
          el('span', 'settings-option-icon', icon),
          el('strong', '', title),
          el('span', 'settings-shortcut-value', value)));
      }
    } else if (this.settingsSection === 'language') {
      addChoice(labels.language, '🌐', [['pt', labels.portuguese], ['en', labels.english]],
        s.language, value => {
          s.language = value;
          this.save.write();
          setLanguage(value);
          this.onChange();
          translatePage(document.getElementById('nav'));
          translatePage(document.getElementById('pause-screen'));
        });
    } else if (this.settingsSection === 'about') {
      group.append(el('div', 'settings-about-card', '',
        el('div', 'settings-about-logo', '⚽'),
        el('h3', '', labels.version),
        el('p', '', labels.aboutText)));
    }
    content.append(group);
    shell.append(sidebar, content);
    root.append(shell);
    const footer = el('footer', 'settings-footer');
    const reset = el('button', 'settings-reset', '', el('span', '', '↻'), el('span', '', labels.reset));
    reset.type = 'button';
    reset.onclick = () => {
      Object.assign(s, { music: .5, sfx: .75, quality: 'alta', actionKey: 'Space', joySide: 'left', language: 'pt' });
      this.save.write();
      setLanguage('pt');
      this.settingsSection = 'audio';
      this.onChange();
      translatePage(document.getElementById('nav'));
      translatePage(document.getElementById('pause-screen'));
      this.render();
    };
    footer.append(reset, el('span', 'settings-autosave', '✓  ' + labels.applied));
    // Durante a pausa, as configurações precisam oferecer retorno explícito
    // ao menu de pausa. O botão é recriado em todo render para sobreviver
    // à troca de idioma, categoria e restauração dos padrões.
    if (this.paused && this.tab === 'settings') {
      const back = el('button', 'pause-back', '', el('span', '', '←'), el('span', '', t('Voltar à pausa')));
      back.type = 'button';
      back.onclick = () => { this.tab = null; this.view = null; this.render(); };
      footer.append(back);
    }
    root.append(footer);
    return [root];
  }

  trainingDetail(id) {
    const d = this.save.data, lang = isEnglish() ? 1 : 0, u = META[id];
    const level = d.meta[id] || 0, full = level >= MAX_ENCHANT;
    const cost = full ? 0 : costOf(id, level);
    const detail = el('section', 'training-detail');
    const heading = el('div', 'training-detail-heading', '',
      el('div', 'training-detail-icon', u.icon),
      el('div', '', '', el('h2', '', u.name[lang]), el('span', 'training-level-label', `${lang ? 'LEVEL' : 'NÍVEL'} ${level}/${MAX_ENCHANT}`)));
    detail.append(heading);
    detail.append(el('p', 'training-description', full
      ? (lang ? 'Maximum level reached. This training is fully upgraded.' : 'Nível máximo alcançado. Este treinamento está totalmente aprimorado.')
      : (lang ? 'Permanent improvement for all your matches.' : 'Melhoria permanente para todas as suas partidas.')));
    const current = level ? describe(id, level, lang) : (lang ? 'Not acquired yet' : 'Ainda não adquirido');
    const next = full ? (lang ? 'Maximum level' : 'Nível máximo') : describe(id, level + 1, lang);
    detail.append(el('div', 'training-effect-block', '',
      el('small', '', lang ? 'CURRENT EFFECT' : 'EFEITO ATUAL'),
      el('strong', '', current),
      el('div', 'training-effect-divider'),
      el('small', '', full ? (lang ? 'STATUS' : 'STATUS') : (lang ? 'NEXT LEVEL' : 'PRÓXIMO NÍVEL')),
      el('strong', full ? 'training-max-text' : 'training-next-text', next)));
    const progress = el('div', 'training-detail-progress');
    for (let i = 0; i < MAX_ENCHANT; i++) progress.append(el('i', i < level ? 'filled' : ''));
    detail.append(progress);
    detail.append(el('div', 'training-level-caption', `${level} / ${MAX_ENCHANT} ${lang ? 'levels' : 'níveis'}`));
    const action = el('button', 'training-buy', full
      ? (lang ? '✓ MAXIMUM LEVEL' : '✓ NÍVEL MÁXIMO')
      : `${lang ? 'Upgrade' : 'Comprar melhoria'} · 🪙 ${cost}`);
    action.disabled = full || d.coins < cost || this.paused;
    action.onclick = () => {
      if (full || !this.save.buyUpgrade(id, cost, MAX_ENCHANT)) return;
      this.onChange(); this.render();
    };
    detail.append(action);
    if (!full && d.coins < cost) detail.append(el('small', 'training-insufficient',
      lang ? 'Not enough coins for this upgrade.' : 'Moedas insuficientes para esta melhoria.'));
    return detail;
  }
  training() {
    const d = this.save.data, lang = isEnglish() ? 1 : 0;
    const ids = Object.keys(META);
    const selected = ids.includes(this.trainingHover) ? this.trainingHover : ids[0];
    const total = spent(d.meta);
    const root = el('section', 'training-screen');
    const header = el('div', 'training-header', '',
      el('div', 'training-title-wrap', '',
        el('span', 'training-title-lines', '///'),
        el('div', '', '', el('h1', '', lang ? 'TRAINING' : 'TREINAMENTOS'),
          el('p', '', lang ? 'Improve your skills and become even stronger!' : 'Melhore suas habilidades e fique ainda mais forte!')),
        el('span', 'training-title-lines', '///')),
      el('div', 'training-wallet', '', el('span', '', '🪙'), el('strong', '', String(d.coins)), el('small', '', lang ? 'COINS' : 'MOEDAS')));
    root.append(header);
    const body = el('div', 'training-layout');
    const gridWrap = el('div', 'training-grid-wrap');
    const grid = el('div', 'training-grid');
    for (const id of ids) {
      const u = META[id], level = d.meta[id] || 0, full = level >= MAX_ENCHANT;
      const tile = el('button', `training-tile${id === selected ? ' selected' : ''}${full ? ' maxed' : ''}`);
      tile.type = 'button';
      tile.setAttribute('aria-label', `${u.name[lang]} ${level}/${MAX_ENCHANT}`);
      tile.title = `${u.name[lang]} · ${level}/${MAX_ENCHANT}`;
      tile.append(el('span', 'training-tile-icon', u.icon));
      const bars = el('span', 'training-bars');
      for (let i = 0; i < MAX_ENCHANT; i++) bars.append(el('i', i < level ? 'filled' : ''));
      tile.append(bars);
      const name = el('span', 'training-tile-name', u.name[lang]);
      tile.append(name);
      const select = () => {
        this.trainingHover = id;
        const old = grid.querySelector('.training-tile.selected');
        if (old) old.classList.remove('selected');
        tile.classList.add('selected');
        detailHost.replaceChildren(this.trainingDetail(id));
      };
      tile.addEventListener('focus', select);
      tile.addEventListener('click', select);
      grid.append(tile);
    }
    gridWrap.append(grid);
    const detailHost = el('div', 'training-detail-host', '', this.trainingDetail(selected));
    body.append(gridWrap, detailHost);
    root.append(body);
    const footer = el('div', 'training-footer');
    footer.append(el('span', '', `${lang ? 'TOTAL INVESTED' : 'TOTAL INVESTIDO'}: 🪙 ${total}`));
    const refund = el('button', 'training-refund', this.refundArmed
      ? (lang ? `Confirm: lose 🪙 ${total - Math.floor(total * .9)}` : `Confirmar: perde 🪙 ${total - Math.floor(total * .9)}`)
      : `${lang ? 'Refund' : 'Reembolsar'} 🪙 ${Math.floor(total * .9)} (-10%)`);
    refund.disabled = !total || this.paused;
    refund.onclick = () => { // dois cliques, porque agora há perda de moedas
      if (this.refundArmed) { this.save.refund(total); this.onChange(); }
      this.refundArmed = !this.refundArmed; this.trainingHover = selected; this.render();
    };
    footer.append(refund);
    root.append(footer);
    return root;
  }
  rows() {
    if (this.tab === 'settings') return this.settings();
    if (this.tab === 'characters') return [this.characters()];
    if (this.tab === 'quests') return this.questRows();
    if (['covenants', 'skills', 'collection'].includes(this.tab)) return this.extras();
    const d = this.save.data;
    if (this.tab === 'maps') return [this.maps()];
    if (this.tab === 'upgrades') return [this.training()];
    const r = d.records || {};
    return [
      this.row(`Vitórias: ${d.wins}. Melhor pontuação: ${r.score || 0}. Maior nível: ${r.maxLevel || 0}`),
      this.row(`Maior sobrevivência: ${clock(r.longestTime || 0)}. Mais derrotados: ${r.mostKills || 0}. Ciclos: ${r.cycles || 0}`),
      ...d.history.map(h => this.row(`${h.won ? 'Vitória' : 'Derrota'}: ${MAPS[h.map].name}, ${CHARACTERS[h.character].name}, ${clock(h.time)}, ${h.kills} derrotados`)),
    ];
  }
  render() {
    const d = this.save.data, c = this.dressed(d.character);
    drawHero(this.hero, c); this.heroName.textContent = d.title ? `${c.name} · ${d.title[isEnglish() ? 1 : 0]}` : c.name;
    this.stage.hidden = !!this.tab || !!this.paused;
    this.panel.hidden = !this.tab;
    this.panel.parentElement?.classList?.toggle('tabbed', !!this.tab);
    this.panel.classList?.toggle('wide', this.tab === 'maps');
    for (const id of ['lobby', 'maps', 'characters', 'upgrades', 'covenants', 'quests', 'settings'])
      document.getElementById?.(`tab-${id}`)?.classList?.toggle('on', id === (this.tab || 'lobby'));
    for (const id of ['prev', 'next']) { const b = document.getElementById?.(id); if (b) b.hidden = d.owned.length < 2; }
    // Jogar e as escolhas da partida existem só no lobby (na pausa, "Continuar" permanece)
    this.setup.hidden = !!this.tab || !!this.paused;
    this.play.hidden = !!this.tab && !this.paused;
    if (this.tab) this.panel.replaceChildren(el('p', 'help', TAB_HELP[this.tab][isEnglish() ? 1 : 0]), ...this.rows());
  }
}
