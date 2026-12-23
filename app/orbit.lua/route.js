import { loader } from '../../lib/loader';

export const dynamic = 'force-dynamic';

export function GET(request) {
  return loader(request, '/api', 'Введите ключ из Discord\\nКнопка Chat Key у бота в Discord');
}
