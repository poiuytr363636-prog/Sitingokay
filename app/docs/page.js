import Link from 'next/link';

export const metadata = { title: 'Orbit API и SDK', robots: { index: false, follow: false } };

const methods = [
  ['Orbit.connect(options)', 'options.space — номер чата, options.key — ключ доступа, options.room — комната, options.interval — секунды опроса'],
  ['chat:Login(key)', 'активировать ключ доступа и сохранить токен'],
  ['chat:Register()', 'привязать аккаунт Roblox без ключа (если чат открыт)'],
  ['chat:Send(text, room)', 'отправить сообщение'],
  ['chat:SendImage(link, room)', 'загрузить картинку по ссылке и отправить'],
  ['chat:Edit(id, text)', 'изменить своё сообщение'],
  ['chat:Delete(id)', 'удалить своё (админ — любое)'],
  ['chat:React(id, emoji)', 'поставить реакцию'],
  ['chat:Poll(room)', 'ручной опрос, возвращает сообщения и последний id'],
  ['chat:OnMessage(fn)', 'колбэк на новые сообщения: fn(message, data)'],
  ['chat:Start(interval)', 'свой цикл опроса в фоне'],
  ['chat:Stop()', 'остановить цикл'],
  ['chat:Players(query)', 'список игроков чата: { q, scope, limit }'],
  ['chat:Search(term)', 'поиск по сообщениям всех доступных комнат'],
  ['chat:Mute(uid, minutes)', 'мут (только администратор чата)'],
  ['chat:Ban(uid, minutes)', 'бан (только администратор)'],
  ['chat:Unmute(uid), chat:Unban(uid), chat:Purge(uid)', 'снять наказание, стереть сообщения игрока'],
  ['chat:IsAdmin()', 'правда ли, что вы администратор (по последнему опросу)'],
  ['chat:Call(path, query, body)', 'любой запрос API напрямую, если нужного метода нет'],
];

const endpoints = [
  ['POST', 'auth/key', 'key', 'активировать ключ, получить токен'],
  ['POST', 'auth/register', '—', 'привязать аккаунт, получить токен'],
  ['GET', 'poll', 'room, after, lite', 'сообщения, игроки, группы, друзья'],
  ['POST', 'send', 'text, room, image', 'отправить сообщение'],
  ['POST', 'edit', 'id, text', 'изменить сообщение'],
  ['POST', 'delete', 'id', 'удалить сообщение'],
  ['POST', 'react', 'id, emoji', 'реакция'],
  ['POST', 'upload', 'url', 'загрузить картинку по ссылке'],
  ['GET', 'users', 'q, scope, limit', 'поиск игроков'],
  ['GET', 'friends', '—', 'друзья и заявки'],
  ['GET', 'searchall', 'q', 'поиск по сообщениям'],
  ['GET', 'profile', 'target', 'профиль игрока'],
  ['POST', 'friend/request, friend/accept, friend/block', 'uid', 'друзья и блокировки'],
  ['POST', 'admin/mute, admin/ban', 'uid, minutes', 'наказание, нужно быть администратором'],
  ['POST', 'admin/unmute, admin/unban, admin/purge', 'uid', 'снять наказание, стереть сообщения'],
  ['POST', 'shield/report', 'flags', 'сообщить о подмене клиента'],
];

export default function Docs() {
  return <main className="docs">
    <p className="muted"><Link href="/">← В панель</Link></p>
    <h1>Orbit API и SDK</h1>
    <p className="lead">
      Чат можно встроить в любой свой скрипт и нарисовать свою гуишку. Наша не обязательна: сервер отдаёт сообщения,
      игроков, друзей и наказания по HTTP, а готовый клиент на Lua берёт на себя ключи и шифрование.
    </p>

    <h2>Быстрый старт</h2>
    <pre>{`local Orbit = loadstring(game:HttpGet("https://ваш-домен/orbit-sdk.lua"))()
local chat = Orbit.connect({ space = "", key = "orbit-…" })

chat:OnMessage(function(message)
    print(message.name, message.text)
    -- здесь рисуете что угодно в своей гуишке
end)

chat:Start()          -- опрос каждые 4 секунды
chat:Send("привет")   -- отправить`}</pre>
    <p className="muted">
      Для чата помощника адрес другой: <code>https://ваш-домен/api/1234567/sdk.lua</code>. Тогда <code>space</code> указывать не нужно:
      адрес уже привязан к чату.
    </p>

    <h2>Своя гуишка на примере</h2>
    <pre>{`local frame = Instance.new("Frame")
frame.Size = UDim2.fromOffset(320, 240)
frame.Parent = game:GetService("CoreGui")

local list = Instance.new("UIListLayout")
list.Parent = frame

chat:OnMessage(function(message)
    local label = Instance.new("TextLabel")
    label.Size = UDim2.new(1, 0, 0, 24)
    label.Text = message.name .. ": " .. message.text
    label.TextXAlignment = Enum.TextXAlignment.Left
    label.TextColor3 = Color3.new(1, 1, 1)
    label.BackgroundTransparency = 1
    label.Parent = frame
end)`}</pre>

    <h2>Методы SDK</h2>
    <div className="table">
      {methods.map(([name, text]) => <div className="table-row" key={name}><code>{name}</code><span>{text}</span></div>)}
    </div>

    <h2>HTTP API</h2>
    <p>
      База: <code>https://ваш-домен/api/chat</code> для общего чата и <code>https://ваш-домен/api/1234567/chat</code> для чата помощника.
      Все запросы требуют заголовок <code>X-Aether-Token</code> с токеном из <code>auth/key</code> или <code>auth/register</code>,
      а в адресе — <code>uid</code>, <code>name</code>, <code>display</code> игрока.
    </p>
    <div className="table">
      {endpoints.map(([method, path, params, text]) => <div className="table-row" key={`${method}-${path}`}>
        <span className={`badge ${method === 'GET' ? '' : 'success'}`}>{method}</span>
        <code>{path}</code>
        <span className="muted">{params}</span>
        <span>{text}</span>
      </div>)}
    </div>

    <h2>Шифрование</h2>
    <p>
      Всё, что идёт между игроком и сервером, зашифровано ChaCha20 и подписано HMAC-SHA256 — во второй версии протокола
      (<code>X-Aether-Shield: 2</code>) целиком, вместе со строкой запроса и ответом сервера. В адресе нет ни
      <code>uid</code>, ни комнаты, ни текста поиска: остаётся один параметр <code>x</code> с зашифрованной строкой.
    </p>
    <ul className="plain">
      <li>Из секрета сессии выводится корневой ключ, а из него четыре независимых: на строку запроса, на тело, на подпись и на ответ.</li>
      <li>Одноразовый номер 12 байт на каждый запрос, у тела и строки запроса разные счётчики — ключевой поток не повторяется.</li>
      <li>Подпись покрывает метод, путь, время, номер и хэш зашифрованных данных, поэтому подменить содержимое по дороге нельзя.</li>
      <li>Ответ сервера тоже зашифрован: без секрета сессии из перехваченного трафика не прочитать ни сообщения, ни список игроков.</li>
      <li>Сервер принимает запросы старого формата (<code>X-Aether-Shield: 1</code>), чтобы не ломать запущенные скрипты.</li>
    </ul>
    <p>
      Сам клиент отдаётся не открытым текстом, а зашифрованной строкой со своим ключом на каждый запрос: в файле нет
      ни кода, ни названий методов, и две копии нельзя сравнить между собой. Если не хотите реализовывать протокол
      сами — берите наш SDK: он уже всё делает и заодно сообщает о подмене клиента.
    </p>

    <h2>Ограничения</h2>
    <ul className="plain">
      <li>Тело запроса — до 4 МБ, картинки короче.</li>
      <li>Лимиты: 1000 сообщений и 10 фото на игрока, 30 дней хранения.</li>
      <li>60 запросов за 10 секунд с одного IP на все API.</li>
      <li>Администратор чата определяется на сервере, в скрипте это не подделать.</li>
    </ul>
    <p className="footnote">Ключи доступа и токены никому не передавайте: по ним можно писать от вашего имени.</p>
  </main>;
}
