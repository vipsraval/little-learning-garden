'use strict';
const element = id => document.getElementById(id);
const tokenKey = 'little-learning-garden.readonly';
const lastLessonKey = 'garden.lastLesson';
const defaultLessonId = 'gujarati-group-01-ka-nga';
const url = 'https://api.github.com/repos/vipsraval/little-learning-garden-lessons/contents/maths/garden.json?ref=main';
let garden;
let subject;
let lesson;
let currentRound;
let roundIndex = 0;
let finishedRound = false;
let answered = 0;
let sessionStartedAt = 0;
let timerId;
let celebrationRun = 0;
let activeAudio;
const successPhrases = [
  'Excellent!', 'You did it!', 'Wonderful work!', 'Amazing counting!',
  'Great job!', 'Brilliant!', 'Super thinking!', 'Fantastic!',
  'Terrific work!', 'You are a maths star!', 'Beautiful counting!', 'Way to go!',
  'Outstanding!', 'Clever work!', 'You kept going!', 'That was awesome!',
  'Remarkable!', 'What a great effort!', 'Magnificent!', 'Garden complete!'
];

function stored(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function store(key,value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key,value);
  } catch { /* The lessons still work without saved progress. */ }
}

function isComplete(item) {
  return stored('garden.done.'+item.id) === 'yes';
}

function stopVoice() {
  window.speechSynthesis?.cancel();
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = undefined;
  }
}

function speak(text,language=lesson?.voiceLanguage||'en-US',audioKind) {
  stopVoice();
  if (lesson?.audioBase && audioKind) {
    const storedAudioIndex = lesson.audioOrder?.indexOf(currentRound?.letter);
    const audioNumber = storedAudioIndex>=0 ? storedAudioIndex+1 : roundIndex+1;
    const number = String(audioNumber).padStart(2,'0');
    activeAudio = new Audio('audio/gujarati/'+lesson.audioBase+'/'+number+'-'+audioKind+'.mp3?v=20261124-2');
    activeAudio.play().catch(() => {
      element('feedback').textContent += ' Tap Listen to hear it again.';
    });
    return;
  }
  if (!window.speechSynthesis) return;
  const voice = new SpeechSynthesisUtterance(text);
  voice.lang = language;
  voice.rate = 0.86;
  const languageCode = language.split('-')[0].toLowerCase();
  const matchingVoice = speechSynthesis.getVoices().find(item => item.lang.toLowerCase().startsWith(languageCode));
  if (matchingVoice) voice.voice = matchingVoice;
  speechSynthesis.speak(voice);
}

function announce(message,spokenMessage=message,audioKind) {
  element('feedback').textContent = message;
  speak(spokenMessage,lesson?.voiceLanguage||'en-US',audioKind);
}

function makeButton(label,action) {
  const button = document.createElement('button');
  button.textContent = label;
  button.onclick = action;
  return button;
}

function celebrate() {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const layer = element('celebration');
  const symbols = ['★','✦','✧','●','◆','—'];
  const colors = ['#e86f51','#f2b84b','#66a96b','#46a9bd','#9368b7'];
  const run = ++celebrationRun;
  layer.replaceChildren();
  for (let index=0; index<34; index++) {
    const piece = document.createElement('span');
    const angle = Math.PI*2*index/34+(Math.random()-.5)*.22;
    const distance = 130+Math.random()*270;
    piece.className = 'celebration-piece';
    piece.textContent = symbols[index%symbols.length];
    piece.style.color = colors[index%colors.length];
    layer.append(piece);
    piece.animate([
      {opacity:0,transform:'translate(-50%,-50%) scale(.3) rotate(0deg)'},
      {opacity:1,offset:.14},
      {opacity:0,transform:'translate(calc(-50% + '+Math.cos(angle)*distance+'px),calc(-50% + '+Math.sin(angle)*distance+'px)) scale(1.1) rotate('+(180+Math.random()*360)+'deg)'}
    ],{
      duration:950+Math.random()*450,
      delay:Math.random()*120,
      easing:'cubic-bezier(.16,.72,.28,1)',
      fill:'forwards'
    });
  }
  setTimeout(() => {
    if (run===celebrationRun) layer.replaceChildren();
  },1600);
}

function stopTimer() {
  if (timerId) clearInterval(timerId);
  timerId = undefined;
}

function updateTime() {
  const seconds = Math.max(0,Math.floor((Date.now()-sessionStartedAt)/1000));
  const minutes = Math.floor(seconds/60);
  element('elapsed').textContent = String(minutes).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
}

function updateTracker() {
  const total = lesson.rounds.length;
  const percentage = Math.round(answered/total*100);
  element('answered').textContent = answered+' / '+total;
  element('points').textContent = percentage+' / 100';
  element('progressFill').style.width = percentage+'%';
}

function startTracker(initialAnswered=0) {
  stopTimer();
  answered = initialAnswered;
  sessionStartedAt = Date.now();
  updateTime();
  updateTracker();
  timerId = setInterval(updateTime,1000);
}

function renderCountRound(current) {
  const board = element('bugs');
  let marked = 0;
  for (let index = 0; index < current.count; index++) {
    const piece = makeButton(lesson.symbol, () => {
      if (finishedRound || piece.getAttribute('aria-pressed') === 'true') return;
      marked++;
      piece.setAttribute('aria-pressed','true');
      piece.setAttribute('aria-label','Counted '+marked);
      piece.textContent = lesson.symbol+' '+marked;
      speak(String(marked));
    });
    piece.setAttribute('aria-label','Count object '+(index+1));
    piece.setAttribute('aria-pressed','false');
    board.append(piece);
  }

  for (const value of current.choices) element('choices').append(makeButton(value, () => {
    if (finishedRound) return;
    if (value !== current.count) {
      const hint = marked === current.count ? lesson.countedHint : current.hint;
      announce(hint,current.hintSpoken||hint);
      return;
    }
    finishRound(current.praise,current.praiseSpoken);
  }));
}

function renderTenFrameRound(current) {
  const board = element('bugs');
  board.classList.add('ten-frame');
  let planted = 0;
  for (let index = 0; index < 10; index++) {
    const space = makeButton('', () => {
      if (finishedRound) return;
      const filled = space.getAttribute('aria-pressed') === 'true';
      planted += filled ? -1 : 1;
      space.setAttribute('aria-pressed',String(!filled));
      space.setAttribute('aria-label',filled ? 'Empty space '+(index+1) : 'Seed '+planted+' planted');
      space.textContent = filled ? '' : lesson.symbol;
      speak(filled ? 'Removed. '+planted : String(planted));
    });
    space.className = 'frame-space';
    space.setAttribute('aria-label','Empty space '+(index+1));
    space.setAttribute('aria-pressed','false');
    board.append(space);
  }

  element('choices').append(makeButton('Done', () => {
    if (finishedRound) return;
    if (planted !== current.count) {
      announce(current.hint+' You have '+planted+'.',current.hintSpoken||current.hint+' You have '+planted+'.');
      return;
    }
    finishRound(current.praise,current.praiseSpoken);
  }));
}

function renderLetterRound(current) {
  const board = element('bugs');
  board.classList.add('letter-board');
  const display = document.createElement('div');
  display.className = current.display.length>2 ? 'letter-display word-display' : 'letter-display';
  display.textContent = current.display;
  board.append(display);
  for (const value of current.choices) {
    const choice = makeButton(value,() => {
      if (finishedRound) return;
      if (value!==current.target) {
        announce(current.hint,current.hintSpoken||current.hint,'hint');
        return;
      }
      finishRound(current.praise,current.praiseSpoken);
    });
    choice.className = 'letter-choice';
    choice.setAttribute('aria-label','Gujarati letter '+value);
    element('choices').append(choice);
  }
}

function prepareAlphabetRound(current) {
  if (lesson.activity !== 'alphabet-card') return;
  const letters = lesson.rounds.map(item => item.letter);
  const distractors = [
    letters[(roundIndex+1)%letters.length],
    letters[(roundIndex+7)%letters.length]
  ].filter((value,index,list) => value!==current.letter && list.indexOf(value)===index);
  for (let offset=2; distractors.length<2; offset++) {
    const candidate = letters[(roundIndex+offset)%letters.length];
    if (candidate!==current.letter && !distractors.includes(candidate)) distractors.push(candidate);
  }
  const choices = [current.letter,...distractors];
  const shift = roundIndex%choices.length;
  current.choices = choices.slice(shift).concat(choices.slice(0,shift));
  current.target = current.letter;
  const pass = current.practicePass||1;
  const promptStarts = ['Learn ','Find ','Remember ','Test ','Master '];
  current.prompt = (promptStarts[Math.min(pass-1,promptStarts.length-1)]||'Practise ')+current.letter;
  current.instruction = pass===1
    ? 'Tap the picture to hear it. Then choose '+current.letter+' below.'
    : 'This is practice '+pass+'. Listen, remember, and choose '+current.letter+'.';
  current.spokenInstruction = current.spoken || current.phrase+'. આ અક્ષર '+current.letter+' છે. '+current.letter+' પર ટૅપ કરો.';
  current.hint = 'Listen again and find '+current.letter+'.';
  current.hintSpoken = 'ફરી સાંભળો. '+current.letter+' શોધો.';
  current.praise = current.phrase+'.';
  current.praiseSpoken = current.phrase+'. અક્ષર ઓળખાઈ ગયો.';
}

function renderAlphabetRound(current) {
  const board = element('bugs');
  board.classList.add('alphabet-board');
  const card = makeButton('',() => speak(current.spokenInstruction,lesson.voiceLanguage,'instruction'));
  card.className = 'alphabet-picture-card';
  card.setAttribute('aria-label','Hear '+current.phrase);
  const letter = document.createElement('strong');
  letter.className = 'alphabet-letter';
  letter.textContent = current.letter;
  const picture = document.createElement('span');
  picture.className = 'alphabet-picture';
  picture.textContent = current.picture;
  const word = document.createElement('strong');
  word.className = 'alphabet-word';
  word.textContent = current.word;
  const phrase = document.createElement('span');
  phrase.className = 'alphabet-phrase';
  phrase.textContent = current.phrase;
  const listen = document.createElement('span');
  listen.className = 'alphabet-listen';
  listen.textContent = '🔊 ચિત્રને સ્પર્શ કરો';
  card.append(letter,picture,word,phrase,listen);
  board.append(card);
  for (const value of current.choices) {
    const choice = makeButton(value,() => {
      if (finishedRound) return;
      if (value!==current.target) {
        announce(current.hint,current.hintSpoken,'hint');
        return;
      }
      finishRound(current.praise,current.praiseSpoken);
    });
    choice.className = 'letter-choice alphabet-choice';
    choice.setAttribute('aria-label','Gujarati letter '+value);
    element('choices').append(choice);
  }
}

function prepareMathRound(current) {
  if (lesson.activity === 'compare') {
    const same = current.left===current.right;
    current.target = same ? 'same' : current.mode==='more'
      ? (current.left>current.right ? 'left' : 'right')
      : (current.left<current.right ? 'left' : 'right');
    current.prompt = same ? 'Are these groups equal?' : 'Which group has '+current.mode+'?';
    current.instruction = same
      ? 'Count both flower groups. If they have the same number, choose Same.'
      : 'Count both flower groups. Tap the group with '+current.mode+'.';
    current.hint = 'Try again. Count the left group, then count the right group.';
    current.praise = same
      ? 'Equal! Both groups have '+current.left+'.'
      : 'Yes! The '+current.target+' group has '+current.mode+'.';
  }
  if (lesson.activity === 'addition') {
    current.target = current.left+current.right;
    current.prompt = 'How many altogether?';
    current.instruction = 'Join the two groups. Count all the garden friends, then choose the total.';
    current.hint = 'Try again. Start with '+current.left+' and count on '+current.right+' more.';
    current.praise = current.left+' plus '+current.right+' equals '+current.target+'.';
  }
  if (lesson.activity === 'subtraction') {
    current.target = current.left-current.right;
    current.prompt = 'How many are left?';
    current.instruction = 'Some garden friends went away. Count the friends that remain.';
    current.hint = 'Try again. Start with '+current.left+' and take away '+current.right+'.';
    current.praise = current.left+' minus '+current.right+' equals '+current.target+'.';
  }
  if (lesson.activity === 'number-line') {
    const adding = lesson.operation==='add';
    current.target = adding ? current.start+current.jump : current.start-current.jump;
    current.prompt = 'Where will the frog land?';
    current.instruction = 'Start at '+current.start+'. Make '+current.jump+' hop'+(current.jump===1?'':'s')+' '+(adding?'forward':'backward')+'. Choose the landing number.';
    current.hint = 'Try again. Start at '+current.start+' and count '+(adding?'forward':'backward')+' '+current.jump+' hops.';
    current.praise = current.start+(adding?' plus ':' minus ')+current.jump+' equals '+current.target+'.';
  }
  if (lesson.activity === 'fact-family') {
    const total = current.left+current.right;
    const facts = {
      'add-left': [current.left+' + '+current.right,total],
      'add-right': [current.right+' + '+current.left,total],
      'subtract-left': [total+' − '+current.left,current.right],
      'subtract-right': [total+' − '+current.right,current.left]
    };
    const [expression,result] = facts[current.kind];
    current.total = total;
    current.target = expression+' = '+result;
    const choices = [current.target,expression+' = '+(result+1),expression+' = '+Math.max(0,result-1)];
    const shift = roundIndex%choices.length;
    current.choices = choices.slice(shift).concat(choices.slice(0,shift));
    current.prompt = 'Which fact belongs in this house?';
    current.instruction = 'Use the three house numbers to choose the true number sentence.';
    current.hint = 'Try again. The family numbers are '+current.left+', '+current.right+', and '+total+'.';
    current.praise = 'Yes! '+current.target+'.';
  }
  if (lesson.activity === 'doubles') {
    current.target = current.number*2;
    current.prompt = 'What is the double?';
    current.instruction = 'Count both equal flower rows. Choose how many flowers there are altogether.';
    current.hint = 'Try again. Count '+current.number+' flowers, then '+current.number+' more.';
    current.praise = current.number+' plus '+current.number+' equals '+current.target+'. That is a double!';
  }
  if (lesson.activity === 'missing-addend') {
    current.target = current.total-current.known;
    current.prompt = 'How many are hiding?';
    current.instruction = 'There are '+current.total+' garden friends altogether. '+current.known+' are showing. Choose how many are hiding.';
    current.hint = 'Try again. Count on from '+current.known+' until you reach '+current.total+'.';
    current.praise = current.known+' plus '+current.target+' equals '+current.total+'. You found the missing number!';
  }
  if (lesson.activity === 'story-problem') {
    const adding = current.operation==='add';
    current.target = adding ? current.left+current.right : current.left-current.right;
    current.story = adding
      ? current.left+' '+current.thing+' were in the garden. '+current.right+' more came to join them. How many are there now?'
      : current.left+' '+current.thing+' were in the garden. '+current.right+' went away. How many are left?';
    current.prompt = 'Listen to the garden story.';
    current.instruction = current.story;
    current.hint = adding
      ? 'Try again. Start with '+current.left+' and add '+current.right+' more.'
      : 'Try again. Start with '+current.left+' and take away '+current.right+'.';
    current.praise = adding
      ? current.left+' plus '+current.right+' equals '+current.target+'.'
      : current.left+' minus '+current.right+' equals '+current.target+'.';
  }
  if (lesson.activity === 'near-doubles') {
    current.target = current.left+current.right;
    current.doubleNumber = Math.min(current.left,current.right);
    current.prompt = 'Use the nearby double.';
    current.instruction = 'The rows are almost equal. Double '+current.doubleNumber+', then add one more.';
    current.hint = 'Try again. '+current.doubleNumber+' plus '+current.doubleNumber+' is '+(current.doubleNumber*2)+'. One more makes what number?';
    current.praise = current.left+' plus '+current.right+' equals '+current.target+'. You used a near double!';
  }
  if (lesson.activity === 'three-addends') {
    current.target = current.first+current.second+current.third;
    current.pairTotal = current.first+current.second;
    current.prompt = 'How many altogether?';
    current.instruction = 'Add the first two garden groups. Then add the third group.';
    current.hint = 'Try again. '+current.first+' plus '+current.second+' is '+current.pairTotal+'. Now add '+current.third+'.';
    current.praise = current.first+' plus '+current.second+' plus '+current.third+' equals '+current.target+'.';
  }
  if (lesson.activity === 'comparison-story') {
    current.target = Math.abs(current.left-current.right);
    current.prompt = 'How many '+current.ask+'?';
    current.instruction = 'The left team has '+current.left+' '+current.thing+'. The right team has '+current.right+'. How many '+current.ask+' does the left team have than the right team?';
    current.hint = 'Try again. Match one from each team. Count the '+current.target+' that do not have a partner.';
    current.praise = 'The difference between '+current.left+' and '+current.right+' is '+current.target+'.';
  }
  if (lesson.activity === 'science-quiz') {
    current.target = current.answer;
    current.instruction = 'Study the picture and choose the best answer.';
    current.spokenInstruction = current.prompt+' Your choices are: '+current.choices.join('. ')+'.';
    current.hint = 'Try again. '+current.clue;
    current.praise = current.explanation;
  }
}

function checkMathAnswer(value,current) {
  if (finishedRound) return;
  if (value!==current.target) {
    announce(current.hint);
    return;
  }
  finishRound(current.praise);
}

function makeGroup(count,label,action) {
  const group = makeButton('',action);
  group.className = 'group-card';
  group.setAttribute('aria-label',label+' group with '+count+' flowers');
  const name = document.createElement('strong');
  name.textContent = label;
  const flowers = document.createElement('span');
  flowers.textContent = '🌼'.repeat(count);
  group.append(name,flowers);
  return group;
}

function renderCompareRound(current) {
  const board = element('bugs');
  board.classList.add('math-board','compare-board');
  board.append(
    makeGroup(current.left,'Left',() => checkMathAnswer('left',current)),
    makeGroup(current.right,'Right',() => checkMathAnswer('right',current))
  );
  const same = makeButton('Same',() => checkMathAnswer('same',current));
  same.className = 'same-choice';
  element('choices').append(same);
}

function renderEquationRound(current) {
  const board = element('bugs');
  board.classList.add('math-board','equation-board');
  const picture = document.createElement('div');
  picture.className = 'equation-picture';
  if (lesson.activity==='addition') {
    picture.innerHTML = '<span>'+lesson.symbol.replace('➕','🐝').repeat(current.left)+'</span><b>+</b><span>'+lesson.symbol.replace('➕','🐝').repeat(current.right)+'</span>';
  } else {
    for (let index=0; index<current.left; index++) {
      const friend = document.createElement('span');
      friend.textContent = '🐸';
      if (index>=current.target) friend.className = 'went-away';
      picture.append(friend);
    }
  }
  const equation = document.createElement('div');
  equation.className = 'equation-text';
  equation.textContent = current.left+(lesson.activity==='addition' ? ' + ' : ' − ')+current.right+' = ?';
  board.append(picture,equation);
  for (const value of current.choices) element('choices').append(makeButton(value,() => checkMathAnswer(value,current)));
}

function renderNumberLineRound(current) {
  const board = element('bugs');
  board.classList.add('math-board','number-line-board');
  const adding = lesson.operation==='add';
  const equation = document.createElement('div');
  equation.className = 'number-line-equation';
  equation.textContent = current.start+(adding?' + ':' − ')+current.jump+' = ?';
  const direction = document.createElement('div');
  direction.className = 'hop-direction';
  direction.textContent = '🐸 Start at '+current.start+' · '+current.jump+' hops '+(adding?'forward':'backward');
  const line = document.createElement('div');
  line.className = 'number-line-points';
  for (let value=0; value<=20; value++) {
    const point = document.createElement('span');
    point.textContent = value;
    if (value===current.start) point.classList.add('start-point');
    const inPath = adding
      ? value>current.start && value<=current.target
      : value<current.start && value>=current.target;
    if (inPath) point.classList.add('hop-point');
    if (value===current.target) point.classList.add('landing-point');
    line.append(point);
  }
  board.append(equation,direction,line);
  requestAnimationFrame(() => {
    const midpoint = (current.start+current.target)/2;
    line.scrollLeft = Math.max(0,midpoint*30-line.clientWidth/2);
  });
  for (const value of current.choices) element('choices').append(makeButton(value,() => checkMathAnswer(value,current)));
}

function renderFactFamilyRound(current) {
  const board = element('bugs');
  board.classList.add('math-board','fact-family-board');
  const house = document.createElement('div');
  house.className = 'family-house';
  const roof = document.createElement('strong');
  roof.textContent = current.total;
  roof.className = 'family-total';
  const left = document.createElement('span');
  left.textContent = current.left;
  const right = document.createElement('span');
  right.textContent = current.right;
  const rooms = document.createElement('div');
  rooms.className = 'family-rooms';
  rooms.append(left,right);
  house.append(roof,rooms);
  const note = document.createElement('p');
  note.textContent = 'These three numbers are one fact family.';
  board.append(house,note);
  for (const value of current.choices) {
    const choice = makeButton(value,() => checkMathAnswer(value,current));
    choice.className = 'equation-choice';
    element('choices').append(choice);
  }
}

function appendMathChoices(current) {
  for (const value of current.choices) element('choices').append(makeButton(value,() => checkMathAnswer(value,current)));
}

function renderDoublesRound(current) {
  const board = element('bugs');
  board.classList.add('math-board','doubles-board');
  const rows = document.createElement('div');
  rows.className = 'double-rows';
  for (let row=0; row<2; row++) {
    const flowerRow = document.createElement('div');
    flowerRow.className = 'double-row';
    flowerRow.textContent = current.number ? '🌻'.repeat(current.number) : 'Empty row';
    rows.append(flowerRow);
  }
  const equation = document.createElement('div');
  equation.className = 'equation-text';
  equation.textContent = current.number+' + '+current.number+' = ?';
  board.append(rows,equation);
  appendMathChoices(current);
}

function renderMissingAddendRound(current) {
  const board = element('bugs');
  board.classList.add('math-board','missing-board');
  const equation = document.createElement('div');
  equation.className = 'equation-text';
  equation.textContent = current.known+' + ? = '+current.total;
  const friends = document.createElement('div');
  friends.className = 'missing-friends';
  for (let index=0; index<current.total; index++) {
    const friend = document.createElement('span');
    friend.textContent = index<current.known ? '🌼' : '🍃';
    friend.setAttribute('aria-label',index<current.known ? 'showing flower' : 'hidden friend');
    friends.append(friend);
  }
  const note = document.createElement('p');
  note.textContent = current.known+' showing · '+current.total+' altogether';
  board.append(equation,friends,note);
  appendMathChoices(current);
}

function renderStoryProblemRound(current) {
  const board = element('bugs');
  board.classList.add('math-board','story-board');
  const story = document.createElement('p');
  story.className = 'story-text';
  story.textContent = current.story;
  const picture = document.createElement('div');
  picture.className = 'story-picture';
  if (current.operation==='add') {
    const first = document.createElement('span');
    first.textContent = current.emoji.repeat(current.left);
    const joining = document.createElement('span');
    joining.className = 'joining-group';
    joining.textContent = current.emoji.repeat(current.right);
    picture.append(first,joining);
  } else {
    for (let index=0; index<current.left; index++) {
      const friend = document.createElement('span');
      friend.textContent = current.emoji;
      if (index>=current.target) friend.className = 'went-away';
      picture.append(friend);
    }
  }
  board.append(story,picture);
  appendMathChoices(current);
}

function renderNearDoublesRound(current) {
  const board = element('bugs');
  board.classList.add('math-board','near-doubles-board');
  const rows = document.createElement('div');
  rows.className = 'near-double-rows';
  for (const count of [current.left,current.right]) {
    const row = document.createElement('div');
    row.className = 'near-double-row';
    for (let index=0; index<count; index++) {
      const flower = document.createElement('span');
      flower.textContent = '🌺';
      if (index>=current.doubleNumber) flower.className = 'one-more-flower';
      row.append(flower);
    }
    rows.append(row);
  }
  const strategy = document.createElement('p');
  strategy.className = 'strategy-note';
  strategy.textContent = 'Double '+current.doubleNumber+' is '+(current.doubleNumber*2)+' · one more makes ?';
  const equation = document.createElement('div');
  equation.className = 'equation-text';
  equation.textContent = current.left+' + '+current.right+' = ?';
  board.append(rows,strategy,equation);
  appendMathChoices(current);
}

function renderThreeAddendsRound(current) {
  const board = element('bugs');
  board.classList.add('math-board','three-addends-board');
  const groups = document.createElement('div');
  groups.className = 'three-groups';
  for (const [index,count] of [current.first,current.second,current.third].entries()) {
    const group = document.createElement('div');
    group.className = index<2 ? 'addend-group easy-pair' : 'addend-group last-group';
    group.textContent = '🌱'.repeat(count);
    group.setAttribute('aria-label','group of '+count+' seeds');
    groups.append(group);
  }
  const strategy = document.createElement('p');
  strategy.className = 'strategy-note';
  strategy.textContent = current.first+' + '+current.second+' = '+current.pairTotal+' · then add '+current.third;
  const equation = document.createElement('div');
  equation.className = 'equation-text';
  equation.textContent = current.first+' + '+current.second+' + '+current.third+' = ?';
  board.append(groups,strategy,equation);
  appendMathChoices(current);
}

function renderComparisonStoryRound(current) {
  const board = element('bugs');
  board.classList.add('math-board','comparison-story-board');
  const teams = document.createElement('div');
  teams.className = 'comparison-teams';
  for (const [label,count] of [['Left team',current.left],['Right team',current.right]]) {
    const team = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = label+' · '+count;
    const pictures = document.createElement('span');
    pictures.textContent = current.emoji.repeat(count);
    team.append(name,pictures);
    teams.append(team);
  }
  const note = document.createElement('p');
  note.className = 'strategy-note';
  note.textContent = 'Match the teams. Count the friends without a partner.';
  board.append(teams,note);
  appendMathChoices(current);
}

function renderScienceQuizRound(current) {
  const board = element('bugs');
  board.classList.add('science-board');
  const visual = document.createElement('div');
  visual.className = 'science-visual';
  visual.textContent = current.visual;
  visual.setAttribute('aria-hidden','true');
  const note = document.createElement('p');
  note.textContent = 'Think like a scientist. Look for evidence before you choose.';
  board.append(visual,note);
  for (const [index,value] of current.choices.entries()) {
    const choice = makeButton(String.fromCharCode(65+index)+'. '+value,() => checkMathAnswer(value,current));
    choice.className = 'science-choice';
    element('choices').append(choice);
  }
}

function finishRound(message,spokenMessage=message) {
  finishedRound = true;
  answered++;
  updateTracker();
  const phrases = lesson.successPhrases||successPhrases;
  const praisePrefix = phrases[roundIndex%phrases.length];
  const praise = praisePrefix+' '+message;
  element('feedback').classList.add('success-feedback');
  celebrate();
  announce(praise,praisePrefix+' '+spokenMessage,'praise');
  const last = roundIndex === lesson.rounds.length-1;
  if (last) {
    store('garden.done.'+lesson.id,'yes');
    store('garden.round.'+lesson.id,null);
    stopTimer();
  } else store('garden.round.'+lesson.id,String(roundIndex+1));
  element('next').textContent = last ? 'Back to my garden' : lesson.activity==='alphabet-card' ? 'Next letter' : lesson.activity==='science-quiz' ? 'Next question' : 'Next garden';
  element('next').hidden = false;
}

function renderRound() {
  const current = lesson.rounds[roundIndex];
  prepareMathRound(current);
  prepareAlphabetRound(current);
  currentRound = current;
  finishedRound = false;
  element('round').textContent = (lesson.activity==='alphabet-card' ? 'Letter ' : lesson.activity==='science-quiz' ? 'Question ' : 'Garden ')+(roundIndex+1)+' of '+lesson.rounds.length;
  element('prompt').textContent = current.prompt;
  element('feedback').textContent = current.instruction;
  element('feedback').classList.remove('success-feedback');
  element('next').hidden = true;
  element('bugs').replaceChildren();
  element('bugs').classList.remove('ten-frame','letter-board','alphabet-board','math-board','compare-board','equation-board','number-line-board','fact-family-board','doubles-board','missing-board','story-board','near-doubles-board','three-addends-board','comparison-story-board','science-board');
  element('choices').replaceChildren();
  if (lesson.activity === 'ten-frame') renderTenFrameRound(current);
  else if (lesson.activity === 'letter-choice') renderLetterRound(current);
  else if (lesson.activity === 'alphabet-card') renderAlphabetRound(current);
  else if (lesson.activity === 'compare') renderCompareRound(current);
  else if (lesson.activity === 'addition' || lesson.activity === 'subtraction') renderEquationRound(current);
  else if (lesson.activity === 'number-line') renderNumberLineRound(current);
  else if (lesson.activity === 'fact-family') renderFactFamilyRound(current);
  else if (lesson.activity === 'doubles') renderDoublesRound(current);
  else if (lesson.activity === 'missing-addend') renderMissingAddendRound(current);
  else if (lesson.activity === 'story-problem') renderStoryProblemRound(current);
  else if (lesson.activity === 'near-doubles') renderNearDoublesRound(current);
  else if (lesson.activity === 'three-addends') renderThreeAddendsRound(current);
  else if (lesson.activity === 'comparison-story') renderComparisonStoryRound(current);
  else if (lesson.activity === 'science-quiz') renderScienceQuizRound(current);
  else renderCountRound(current);
  if (!element('parentTools').hidden) {
    const firstMatch = lesson.rounds.findIndex(item => item.letter===current.letter);
    element('letterJump').value = String(firstMatch);
  }
}

function prepareParentTools() {
  const isAlphabet = lesson.activity==='alphabet-card';
  element('parentTools').hidden = !isAlphabet;
  if (!isAlphabet) return;
  const uniqueLetters = [];
  lesson.rounds.forEach((item,index) => {
    if (!uniqueLetters.some(entry => entry.item.letter===item.letter)) uniqueLetters.push({item,index});
  });
  element('letterJump').replaceChildren(...uniqueLetters.map(({item,index}) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = item.letter+' — '+item.word;
    return option;
  }));
  const firstMatch = lesson.rounds.findIndex(item => item.letter===lesson.rounds[roundIndex].letter);
  element('letterJump').value = String(firstMatch);
  element('restartAlphabet').textContent = 'Start from '+lesson.rounds[0].letter;
}

function jumpToAlphabetRound(index) {
  if (lesson.activity!=='alphabet-card' || !Number.isInteger(index) || index<0 || index>=lesson.rounds.length) return;
  store('garden.done.'+lesson.id,null);
  store('garden.round.'+lesson.id,String(index));
  store(lastLessonKey,lesson.id);
  roundIndex = index;
  startTracker(roundIndex);
  renderRound();
  speak(currentRound.spokenInstruction,currentRound.voiceLanguage||lesson.voiceLanguage,'instruction');
  window.scrollTo({top:0,behavior:'smooth'});
}

function subjectForLesson(item) {
  return garden.subjects.find(entry => entry.id===(item.subject||garden.defaultSubjectId));
}

function lessonsForSubject(item) {
  return garden.lessons.filter(entry => !entry.hidden && (entry.subject||garden.defaultSubjectId)===item.id);
}

function hydratePracticeLessons(data) {
  for (const item of data.lessons) {
    if (!item.sourceLessonId || !Array.isArray(item.practiceLetters)) continue;
    const source = data.lessons.find(entry => entry.id===item.sourceLessonId);
    if (!source || !Array.isArray(source.rounds)) continue;
    const cards = item.practiceLetters.map(letter => source.rounds.find(card => card.letter===letter)).filter(Boolean);
    const repeats = item.practiceRepeats||4;
    item.audioBase = source.audioBase;
    item.audioOrder = source.audioOrder;
    item.successPhrases = source.successPhrases;
    item.voiceLanguage = source.voiceLanguage;
    item.rounds = [];
    for (let pass=1; pass<=repeats; pass++) {
      for (const card of cards) item.rounds.push({...card,practicePass:pass});
    }
  }
}

function lessonLink(item) {
  const link = document.createElement('a');
  link.href = '#lesson/'+item.id;
  link.textContent = item.skill+' · '+(isComplete(item) ? 'Completed' : 'Ready');
  return link;
}

function lessonCard(item) {
  const card = document.createElement('div');
  card.className = 'card';
  const icon = document.createElement('span');
  icon.className = 'icon';
  icon.textContent = item.symbol;
  icon.setAttribute('aria-hidden','true');
  card.append(icon,lessonLink(item));
  return card;
}

function search() {
  const term = element('search').value.toLowerCase().trim();
  const matches = lessonsForSubject(subject).filter(item => (item.title+' '+item.skill).toLowerCase().includes(term));
  element('catalog').replaceChildren(...matches.map(lessonCard));
  if (!matches.length) element('catalog').textContent = 'No matching lessons.';
}

function navigate() {
  stopVoice();
  const route = location.hash.slice(1).split('/');
  let page = route[0];
  if (!['lesson','skills','subject'].includes(page)) page = 'subject';
  if (!garden) page = 'gate';
  if (page === 'lesson') {
    lesson = garden.lessons.find(item => item.id===route[1] && !item.hidden)
      || garden.lessons.find(item => item.id===defaultLessonId)
      || garden.lessons.find(item => !item.hidden);
    subject = subjectForLesson(lesson);
  } else if (page!=='gate') {
    subject = garden.subjects.find(item => item.id===route[1])||garden.subjects.find(item => item.id===garden.defaultSubjectId);
    page = page==='skills' ? 'skills' : 'home';
  }
  for (const id of ['gate','home','skills','lesson']) element(id).hidden = id !== page;
  element('nav').hidden = !garden;
  if (page === 'home') {
    const featured = garden.lessons.find(item => item.id===subject.featuredLessonId)||lessonsForSubject(subject)[0];
    element('homeKicker').textContent = subject.eyebrow;
    element('homeTitle').textContent = subject.homeTitle;
    element('pathTitle').textContent = subject.pathTitle;
    element('viewSkills').href = '#skills/'+subject.id;
    element('title').textContent = featured.title;
    element('summary').textContent = featured.summary;
    element('start').textContent = isComplete(featured) ? 'Play again' : 'Start lesson';
    element('start').href = '#lesson/'+featured.id;
    element('path').replaceChildren(...lessonsForSubject(subject).map(lessonCard));
  }
  if (page === 'skills') {
    element('skillsKicker').textContent = subject.eyebrow;
    element('skillsTitle').textContent = subject.libraryTitle;
    search();
  }
  if (page === 'lesson') {
    const savedRound = Number(stored('garden.round.'+lesson.id));
    roundIndex = !isComplete(lesson) && Number.isInteger(savedRound) && savedRound>0 && savedRound<lesson.rounds.length ? savedRound : 0;
    store(lastLessonKey,lesson.id);
    element('lessonKicker').textContent = subject.eyebrow;
    element('lessonTitle').textContent = lesson.title;
    element('listen').textContent = subject.id==='gujarati' ? '🔊 સાંભળો' : '🔊 Read to me';
    document.querySelector('.tracker-finished span').textContent = lesson.activity==='alphabet-card' ? 'Letters learned' : lesson.activity==='science-quiz' ? 'Questions answered' : 'Gardens finished';
    startTracker(roundIndex);
    prepareParentTools();
    renderRound();
  } else {
    element('parentTools').hidden = true;
    stopTimer();
  }
  element('brand').href = '#subject/'+(subject?.id||garden?.defaultSubjectId||'maths');
  element('skillNav').href = '#skills/'+(subject?.id||garden?.defaultSubjectId||'maths');
  for (const link of document.querySelectorAll('[data-subject]')) {
    if (link.dataset.subject===subject?.id) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  window.scrollTo(0,0);
}

async function unlock(token,remember) {
  element('open').disabled = true;
  element('status').textContent = 'Opening your garden…';
  try {
    const response = await fetch(url,{
      headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github.raw+json'},
      cache:'no-store',credentials:'omit',redirect:'error'
    });
    if (!response.ok) throw new Error([401,403,404].includes(response.status)
      ? 'Access unavailable. Check the token’s expiry and read access to the lessons repository.'
      : 'GitHub is unavailable. Please try again.');
    const data = await response.json();
    if (!Array.isArray(data.subjects) || !data.subjects.length || !Array.isArray(data.lessons) || !data.lessons.length) throw new Error('The lessons could not be loaded.');
    hydratePracticeLessons(data);
    garden = data;
    store(tokenKey,remember ? token : null);
    element('key').value = '';
    element('status').textContent = '';
    if (!location.hash) {
      const savedLessonId = stored(lastLessonKey);
      const resumeLesson = data.lessons.find(item => item.id===savedLessonId && !item.hidden)
        || data.lessons.find(item => item.id===defaultLessonId && !item.hidden)
        || data.lessons.find(item => !item.hidden);
      location.hash = 'lesson/'+resumeLesson.id;
    } else navigate();
  } catch (error) {
    element('status').textContent = error instanceof TypeError ? 'Could not connect. Check your internet connection and try again.' : error.message;
  } finally { element('open').disabled = false; }
}

element('unlock').onsubmit = event => {
  event.preventDefault();
  unlock(element('key').value.trim(),element('remember').checked);
};
element('lock').onclick = () => {
  store(tokenKey,null);
  location.replace(location.pathname);
};
element('next').onclick = () => {
  if (roundIndex === lesson.rounds.length-1) location.hash = 'subject/'+subject.id;
  else {
    roundIndex++;
    renderRound();
    speak(currentRound.spokenInstruction||currentRound.prompt+' '+currentRound.instruction,lesson.voiceLanguage||'en-US','instruction');
  }
};
element('listen').onclick = () => speak(currentRound.spokenInstruction||currentRound.prompt+' '+currentRound.instruction,lesson.voiceLanguage||'en-US','instruction');
element('jumpLetter').onclick = () => jumpToAlphabetRound(Number(element('letterJump').value));
element('restartAlphabet').onclick = () => jumpToAlphabetRound(0);
element('search').oninput = search;
window.addEventListener('hashchange',navigate);
navigate();
const remembered = stored(tokenKey);
if (remembered) unlock(remembered,true);
