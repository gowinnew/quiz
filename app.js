(function () {
	'use strict';

	// DOM elements
	const startScreen = document.getElementById('start-screen');
	const examScreen = document.getElementById('exam-screen');
	const resultScreen = document.getElementById('result-screen');
	const startForm = document.getElementById('start-form');
	const candidateNameInput = document.getElementById('candidateName');
	const candidateEmailInput = document.getElementById('candidateEmail');
	const candidateSummary = document.getElementById('candidateSummary');
	const questionList = document.getElementById('questionList');
	const submitBtn = document.getElementById('submitBtn');
	const timerBadge = document.getElementById('timer');
	const resultSummary = document.getElementById('resultSummary');
	const reviewBtn = document.getElementById('reviewBtn');
	const restartBtn = document.getElementById('restartBtn');

	// Config
	const EXAM_MINUTES = 100; // 100-minute exam
	const QUESTIONS_URL = 'questions.json';

	// State
	let questions = [];
	let answers = new Map(); // key: question id, value: choice index
	let timerId = null;
	let remainingSeconds = EXAM_MINUTES * 60;
	let candidate = { name: '', email: '' };
	let submitted = false;

	function show(el) {
		el.classList.remove('hidden');
	}
	function hide(el) {
		el.classList.add('hidden');
	}

	function formatSeconds(totalSeconds) {
		const m = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
		const s = Math.floor(totalSeconds % 60).toString().padStart(2, '0');
		return `${m}:${s}`;
	}

	function startTimer() {
		timerBadge.style.visibility = 'visible';
		timerBadge.textContent = formatSeconds(remainingSeconds);
		timerId = setInterval(() => {
			remainingSeconds -= 1;
			if (remainingSeconds <= 0) {
				clearInterval(timerId);
				remainingSeconds = 0;
				timerBadge.textContent = '00:00';
				submitExam();
				return;
			}
			if (remainingSeconds <= 5 * 60) {
				timerBadge.classList.add('timer-warning');
			}
			timerBadge.textContent = formatSeconds(remainingSeconds);
		}, 1000);
	}

	async function loadQuestions() {
		const response = await fetch(QUESTIONS_URL, { cache: 'no-store' });
		if (!response.ok) throw new Error('Failed to load questions');
		const data = await response.json();
		if (!Array.isArray(data)) throw new Error('Invalid questions format');
		questions = data.map(normalizeQuestion);
	}

	function normalizeQuestion(q) {
		return {
			id: q.id,
			question: q.question,
			choices: Array.isArray(q.choices) ? q.choices : [],
			correct_index: typeof q.correct_index === 'number' ? q.correct_index : -1,
			topic: q.topic || ''
		};
	}

	function renderQuestions() {
		questionList.innerHTML = '';
		questions.forEach((q, idx) => {
			const card = document.createElement('div');
			card.className = 'question-card mb-3';
			card.setAttribute('data-question-id', String(q.id));

			const header = document.createElement('div');
			header.className = 'd-flex justify-content-between align-items-start mb-2';
			header.innerHTML = `
				<div>
					<div class="fw-semibold">Q${idx + 1}. ${escapeHtml(q.question)}</div>
					<div class="text-muted small">Topic: ${escapeHtml(q.topic)}</div>
				</div>
			`;
			card.appendChild(header);

			const list = document.createElement('div');
			list.className = 'd-grid gap-2';
			q.choices.forEach((choice, cIdx) => {
				const choiceId = `q${q.id}_c${cIdx}`;
				const wrapper = document.createElement('div');
				wrapper.className = 'choice-item form-check';
				wrapper.innerHTML = `
					<input class="form-check-input" type="radio" name="q_${q.id}" id="${choiceId}" value="${cIdx}">
					<label class="form-check-label" for="${choiceId}">${escapeHtml(choice)}</label>
				`;
				const input = wrapper.querySelector('input');
				input.addEventListener('change', () => {
					answers.set(q.id, cIdx);
				});
				list.appendChild(wrapper);
			});

			card.appendChild(list);
			questionList.appendChild(card);
		});
	}

	function validateStartForm() {
		let valid = true;
		if (!candidateNameInput.value.trim()) {
			candidateNameInput.classList.add('is-invalid');
			valid = false;
		} else {
			candidateNameInput.classList.remove('is-invalid');
		}
		const email = candidateEmailInput.value.trim();
		const emailOk = /.+@.+\..+/.test(email);
		if (!emailOk) {
			candidateEmailInput.classList.add('is-invalid');
			valid = false;
		} else {
			candidateEmailInput.classList.remove('is-invalid');
		}
		return valid;
	}

	function startExamFlow() {
		candidate = {
			name: candidateNameInput.value.trim(),
			email: candidateEmailInput.value.trim()
		};
		candidateSummary.textContent = `${candidate.name} • ${candidate.email}`;
		hide(startScreen);
		show(examScreen);
		startTimer();
	}

	function computeScore() {
		let correct = 0;
		questions.forEach(q => {
			const ans = answers.get(q.id);
			if (ans === q.correct_index) correct += 1;
		});
		return { correct, total: questions.length, percent: Math.round((correct / questions.length) * 100) };
	}

	function submitExam() {
		if (submitted) return;
		submitted = true;
		if (timerId) clearInterval(timerId);
		const { correct, total, percent } = computeScore();
		resultSummary.innerHTML = `
			<p class="mb-1">Candidate: <strong>${escapeHtml(candidate.name)}</strong> (${escapeHtml(candidate.email)})</p>
			<p class="mb-1">Time Taken: <strong>${formatSeconds(EXAM_MINUTES * 60 - remainingSeconds)}</strong></p>
			<p class="mb-1">Score: <strong>${correct}</strong> / ${total}</p>
			<p class="mb-1">Percentage: <strong>${percent}%</strong></p>
		`;
		hide(examScreen);
		show(resultScreen);
	}

	function reviewAnswers() {
		// Show selections and correct answers after submission
		const cards = questionList.querySelectorAll('.question-card');
		cards.forEach(card => {
			const qId = Number(card.getAttribute('data-question-id'));
			const q = questions.find(x => x.id === qId);
			if (!q) return;
			const selected = answers.get(qId);
			const inputs = card.querySelectorAll('input[type="radio"]');
			inputs.forEach((input, idx) => {
				input.disabled = true;
				const label = card.querySelector(`label[for="${input.id}"]`);
				label.classList.remove('text-success', 'text-danger', 'fw-semibold');
				if (idx === q.correct_index) {
					label.classList.add('text-success', 'fw-semibold');
				}
				if (selected !== undefined && idx === selected && selected !== q.correct_index) {
					label.classList.add('text-danger');
				}
				if (selected !== undefined && idx === selected) {
					input.checked = true;
				}
			});
		});
		// Reveal the question list within results for review
		show(examScreen);
	}

	function restartExam() {
		answers = new Map();
		remainingSeconds = EXAM_MINUTES * 60;
		submitted = false;
		timerBadge.classList.remove('timer-warning');
		// Reset selections
		renderQuestions();
		hide(resultScreen);
		show(startScreen);
		candidateNameInput.value = '';
		candidateEmailInput.value = '';
		candidateSummary.textContent = '';
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	function escapeHtml(str) {
		return String(str)
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#039;');
	}

	// Event wiring
	startForm.addEventListener('submit', async (e) => {
		e.preventDefault();
		if (!validateStartForm()) return;
		try {
			if (questions.length === 0) {
				await loadQuestions();
				renderQuestions();
			}
			startExamFlow();
		} catch (err) {
			alert('Unable to start exam. Please try again.');
			console.error(err);
		}
	});

	submitBtn.addEventListener('click', () => {
		if (confirm('Are you sure you want to submit the exam?')) {
			submitExam();
		}
	});

	reviewBtn.addEventListener('click', () => {
		reviewAnswers();
	});

	restartBtn.addEventListener('click', () => {
		restartExam();
	});

	// Preload questions on page load for snappier UX
	window.addEventListener('load', async () => {
		try {
			await loadQuestions();
			renderQuestions();
		} catch (e) {
			// Fail silently on preload; handled on start
			console.warn('Preload questions failed:', e);
		}
	});
})();



