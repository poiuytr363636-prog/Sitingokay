import { findHelper } from '../../../lib/helpers';
import { loader } from '../../../lib/loader';
import { runIn } from '../../../lib/space';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  const { space } = await context.params;
  try {
    if (!(await findHelper(space))) return new Response('error("Orbit: такого чата нет")', { status: 404 });
    return await runIn(space, () => loader(request, `/api/${space}`, 'Введите ключ доступа\\nЕго выдаёт администратор этого чата'));
  } catch {
    return new Response('error("Orbit: чат пока недоступен")', { status: 503 });
  }
}
