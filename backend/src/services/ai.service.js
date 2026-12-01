import { config } from '../config.js';
import { MAX_BREAKDOWN_STEPS, MIN_BREAKDOWN_STEPS } from '../utils/constants.js';
import { httpError } from '../utils/errors.js';

const INSTRUCTIONS = [
  `Break the task into ${MIN_BREAKDOWN_STEPS}-${MAX_BREAKDOWN_STEPS} short, actionable steps.`,
  'Put them in a sensible order and make them specific to the task.',
].join(' ');

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    steps: { type: 'array', items: { type: 'string' } },
  },
  required: ['steps'],
  additionalProperties: false,
};

function isValidBreakdown(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    Array.isArray(value.steps) &&
    value.steps.length >= MIN_BREAKDOWN_STEPS &&
    value.steps.length <= MAX_BREAKDOWN_STEPS &&
    value.steps.every((step) => typeof step === 'string' && step.trim())
  );
}

/** Ask OpenAI for actionable steps for one task. */
export async function breakdownTask(task) {
  const { apiKey, baseUrl, model, timeoutMs } = config.openai;

  if (!apiKey) {
    throw httpError(500, 'OpenAI API key is missing');
  }

  const requestBody = {
    model,
    instructions: INSTRUCTIONS,
    input: task.description ? `${task.title}\n${task.description}` : task.title,
    store: false,
    text: {
      format: {
        type: 'json_schema',
        name: 'task_breakdown',
        strict: true,
        schema: RESPONSE_SCHEMA,
      },
    },
  };

  let response;
  try {
    response = await fetch(`${baseUrl}/responses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw httpError(504, 'OpenAI request timed out');
    }
    throw httpError(502, `OpenAI request failed: ${error.message}`);
  }

  if (!response.ok) {
    throw httpError(502, `OpenAI API request failed with status ${response.status}`);
  }

  const data = await response.json();
  const output = data.output
    ?.flatMap((item) => item.content ?? [])
    .find((item) => item.type === 'output_text');

  if (data.status !== 'completed' || !output) {
    throw httpError(502, 'OpenAI returned an unexpected response');
  }

  let parsed;
  try {
    parsed = JSON.parse(output.text);
  } catch {
    throw httpError(502, 'OpenAI returned malformed JSON');
  }

  if (!isValidBreakdown(parsed)) {
    throw httpError(502, 'OpenAI returned an invalid breakdown');
  }

  return parsed.steps;
}
