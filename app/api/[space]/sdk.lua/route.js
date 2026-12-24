import { findHelper } from '../../../../lib/helpers';
import { sdk } from '../../../../lib/loader';
import { runIn } from '../../../../lib/space';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  const { space } = await context.params;
  if (!/^\d{7}$/.test(space)) return new Response('error("Orbit: неверный адрес чата")', { status: 404 });
  try {
    if (!(await findHelper(space))) return new Response('error("Orbit: такого чата нет")', { status: 404 });
    return await runIn(space, () => sdk(request, `/api/${space}`, space));
  } catch {
    return new Response('error("Orbit: чат пока недоступен")', { status: 503 });
  }
}
