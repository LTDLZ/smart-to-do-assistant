export async function breakdownTask(task) {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error('OpenAI API key is missing');
  }

  const response = await fetch(
    'https://api.openai.com/v1/responses',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        instructions:
          'Break the task into 3–5 short, actionable steps. Put them in a sensible order and make them specific to the task.',
        input: task.description
          ? `${task.title}\n${task.description}`
          : task.title,
        store: false,
        text: {
          format: {
            type: 'json_schema',
            name: 'task_breakdown',
            strict: true,
            schema: {
              type: 'object',
              properties: {
                steps: {
                  type: 'array',
                  items: { type: 'string' }
                }
              },
              required: ['steps'],
              additionalProperties: false
            }
          }
        }
      }),
      signal: AbortSignal.timeout(30000)
    }
  );

  if (!response.ok) {
    throw new Error('OpenAI API request failed');
  }

  const data = await response.json();

  const output = data.output
    ?.flatMap(item => item.content || [])
    .find(item => item.type === 'output_text');

  if (data.status !== 'completed' || !output) {
    throw new Error('Invalid OpenAI response');
  }

  const result = JSON.parse(output.text);

  if (
    !Array.isArray(result.steps) ||
    result.steps.length < 3 ||
    result.steps.length > 5 ||
    !result.steps.every(
      step => typeof step === 'string' && step.trim()
    )
  ) {
    throw new Error('Invalid task breakdown');
  }

  return result.steps;
}
