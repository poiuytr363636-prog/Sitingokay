local players = game:GetService("Players")
local tween_service = game:GetService("TweenService")
local user_input_service = game:GetService("UserInputService")

local local_player = players.LocalPlayer
local is_touch = user_input_service.TouchEnabled and not user_input_service.KeyboardEnabled

local function resolve_gui_parent()
    local ok, core = pcall(function()
        return game:GetService("CoreGui")
    end)
    if ok and core then
        local test_ok = pcall(function()
            local probe = Instance.new("Folder")
            probe.Parent = core
            probe:Destroy()
        end)
        if test_ok then return core end
    end
    return local_player and local_player:WaitForChild("PlayerGui") or nil
end

local function make_font(weight)
    local ok, font = pcall(function()
        return Font.new("rbxassetid://12187365364", weight)
    end)
    if ok and font then return font end
    return Font.fromEnum(Enum.Font.Gotham)
end

local fonts = {
    regular = make_font(Enum.FontWeight.Regular),
    medium = make_font(Enum.FontWeight.Medium),
    bold = make_font(Enum.FontWeight.Bold),
}

local palette = {
    rail = Color3.fromRGB(30, 31, 34),
    sidebar = Color3.fromRGB(43, 45, 49),
    panel = Color3.fromRGB(49, 51, 56),
    user_bar = Color3.fromRGB(35, 36, 40),
    input = Color3.fromRGB(56, 58, 64),
    hover = Color3.fromRGB(53, 55, 60),
    active = Color3.fromRGB(64, 66, 73),
    divider = Color3.fromRGB(63, 65, 71),
    text = Color3.fromRGB(242, 243, 245),
    text_dim = Color3.fromRGB(181, 186, 193),
    text_muted = Color3.fromRGB(148, 155, 164),
    blurple = Color3.fromRGB(88, 101, 242),
    green = Color3.fromRGB(35, 165, 90),
    amber = Color3.fromRGB(240, 178, 50),
    red = Color3.fromRGB(242, 63, 67),
}

local channels = {
    { id = "global", name = "global-chat", label = "CHAT GLOBAL", topic = "Global chat for everyone" },
    { id = "russian", name = "russian-chat", label = "CHAT RUSSIAN", topic = "Общение на русском языке" },
    { id = "english", name = "english-chat", label = "CHAT ENGLISH", topic = "English speaking channel" },
}

local function pixels(x, y)
    return UDim2.fromOffset(x, y)
end

local function create(class_name, parent, props)
    local inst = Instance.new(class_name)
    if class_name == "Frame" or class_name == "ScrollingFrame" then
        inst.BorderSizePixel = 0
    elseif class_name == "TextLabel" or class_name == "TextButton" or class_name == "TextBox" then
        inst.BorderSizePixel = 0
        inst.FontFace = fonts.regular
        if class_name == "TextButton" then inst.AutoButtonColor = false end
    end
    if props then
        for k, v in props do
            inst[k] = v
        end
    end
    if parent then inst.Parent = parent end
    return inst
end

local function round(inst, radius)
    return create("UICorner", inst, { CornerRadius = UDim.new(0, radius) })
end

local function tween(inst, duration, goals)
    local t = tween_service:Create(inst, TweenInfo.new(duration, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), goals)
    t:Play()
    return t
end

local function bind_drag(handle, target)
    local dragging = false
    local start_mouse = Vector2.zero
    local start_pos = Vector2.zero
    local conns = {}

    table.insert(conns, handle.InputBegan:Connect(function(input)
        local t = input.UserInputType
        if t == Enum.UserInputType.MouseButton1 or t == Enum.UserInputType.Touch then
            dragging = true
            start_mouse = Vector2.new(input.Position.X, input.Position.Y)
            start_pos = Vector2.new(target.Position.X.Offset, target.Position.Y.Offset)
        end
    end))

    table.insert(conns, user_input_service.InputChanged:Connect(function(input)
        if not dragging then return end
        local t = input.UserInputType
        if t == Enum.UserInputType.MouseMovement or t == Enum.UserInputType.Touch then
            local delta = Vector2.new(input.Position.X, input.Position.Y) - start_mouse
            local next_pos = pixels(math.round(start_pos.X + delta.X), math.round(start_pos.Y + delta.Y))
            if target.Position ~= next_pos then
                target.Position = next_pos
            end
        end
    end))

    table.insert(conns, user_input_service.InputEnded:Connect(function(input)
        local t = input.UserInputType
        if t == Enum.UserInputType.MouseButton1 or t == Enum.UserInputType.Touch then
            dragging = false
        end
    end))

    return conns
end

local function current_time()
    local ok, t = pcall(os.date, "%H:%M")
    return ok and t or "00:00"
end

local function escape_rich_text(value)
    return (value:gsub("&", "&amp;"):gsub("<", "&lt;"):gsub(">", "&gt;"))
end

local function create_chat_gui(options)
    options = type(options) == "table" and options or {}
    local title = tostring(options.Title or "Project Monterey")
    local toggle_key = typeof(options.ToggleKey) == "EnumItem" and options.ToggleKey or Enum.KeyCode.RightShift
    local size = typeof(options.Size) == "Vector2" and options.Size or Vector2.new(780, 500)

    local screen = create("ScreenGui", resolve_gui_parent(), {
        Name = "MontereyDiscordChat",
        ResetOnSpawn = false,
        IgnoreGuiInset = true,
        ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
        DisplayOrder = 100,
    })

    local camera = workspace.CurrentCamera
    local vp = camera and camera.ViewportSize or Vector2.new(1280, 720)
    local main = create("Frame", screen, {
        BackgroundColor3 = palette.panel,
        Size = pixels(size.X, size.Y),
        Position = pixels(math.round((vp.X - size.X) / 2), math.round((vp.Y - size.Y) / 2)),
        ClipsDescendants = true,
    })
    round(main, 12)
    create("UIStroke", main, { Color = palette.divider, Transparency = 0.25, Thickness = 1 })

    local rail = create("Frame", main, {
        BackgroundColor3 = palette.rail,
        Size = UDim2.new(0, 68, 1, 0),
    })
    create("Frame", rail, {
        BackgroundColor3 = palette.text,
        AnchorPoint = Vector2.new(0, 0.5),
        Position = UDim2.new(0, 0, 0, 34),
        Size = pixels(4, 34),
    })
    local server_icon = create("Frame", rail, {
        BackgroundColor3 = palette.blurple,
        AnchorPoint = Vector2.new(0.5, 0),
        Position = UDim2.new(0.5, 0, 0, 12),
        Size = pixels(44, 44),
    })
    round(server_icon, 14)
    create("TextLabel", server_icon, {
        BackgroundTransparency = 1,
        Size = UDim2.fromScale(1, 1),
        FontFace = fonts.bold,
        Text = "M",
        TextColor3 = palette.text,
        TextSize = 20,
    })

    local sidebar_width = vp.X < 620 and 160 or 212
    local sidebar = create("Frame", main, {
        BackgroundColor3 = palette.sidebar,
        Position = pixels(68, 0),
        Size = UDim2.new(0, sidebar_width, 1, 0),
    })

    local server_header = create("Frame", sidebar, {
        BackgroundTransparency = 1,
        Size = UDim2.new(1, 0, 0, 48),
    })
    create("TextLabel", server_header, {
        BackgroundTransparency = 1,
        Position = pixels(14, 0),
        Size = UDim2.new(1, -28, 1, 0),
        FontFace = fonts.bold,
        Text = title,
        TextColor3 = palette.text,
        TextSize = 14,
        TextXAlignment = Enum.TextXAlignment.Left,
        TextTruncate = Enum.TextTruncate.AtEnd,
    })
    create("Frame", sidebar, {
        BackgroundColor3 = palette.rail,
        Position = pixels(0, 48),
        Size = UDim2.new(1, 0, 0, 1),
    })

    create("TextLabel", sidebar, {
        BackgroundTransparency = 1,
        Position = pixels(14, 62),
        Size = UDim2.new(1, -28, 0, 16),
        FontFace = fonts.bold,
        Text = "MAIN CHATS",
        TextColor3 = palette.text_muted,
        TextSize = 10,
        TextXAlignment = Enum.TextXAlignment.Left,
    })

    local channel_host = create("Frame", sidebar, {
        BackgroundTransparency = 1,
        Position = pixels(8, 84),
        Size = UDim2.new(1, -16, 1, -144),
    })
    create("UIListLayout", channel_host, {
        Padding = UDim.new(0, 4),
        SortOrder = Enum.SortOrder.LayoutOrder,
    })

    local user_bar = create("Frame", sidebar, {
        BackgroundColor3 = palette.user_bar,
        AnchorPoint = Vector2.new(0, 1),
        Position = UDim2.fromScale(0, 1),
        Size = UDim2.new(1, 0, 0, 52),
    })
    local avatar = create("Frame", user_bar, {
        BackgroundColor3 = palette.blurple,
        AnchorPoint = Vector2.new(0, 0.5),
        Position = UDim2.new(0, 10, 0.5, 0),
        Size = pixels(32, 32),
    })
    round(avatar, 16)
    local display_name = local_player and local_player.DisplayName or "Player"
    local username = local_player and local_player.Name or "player"
    create("TextLabel", avatar, {
        BackgroundTransparency = 1,
        Size = UDim2.fromScale(1, 1),
        FontFace = fonts.bold,
        Text = string.upper(string.sub(display_name, 1, 1)),
        TextColor3 = palette.text,
        TextSize = 14,
    })
    local status_dot = create("Frame", avatar, {
        BackgroundColor3 = palette.amber,
        AnchorPoint = Vector2.new(1, 1),
        Position = UDim2.new(1, 2, 1, 2),
        Size = pixels(12, 12),
    })
    round(status_dot, 6)
    create("UIStroke", status_dot, { Color = palette.user_bar, Thickness = 2 })

    create("TextLabel", user_bar, {
        BackgroundTransparency = 1,
        Position = pixels(50, 10),
        Size = UDim2.new(1, -58, 0, 16),
        FontFace = fonts.bold,
        Text = display_name,
        TextColor3 = palette.text,
        TextSize = 12,
        TextXAlignment = Enum.TextXAlignment.Left,
        TextTruncate = Enum.TextTruncate.AtEnd,
    })
    local user_status_label = create("TextLabel", user_bar, {
        BackgroundTransparency = 1,
        Position = pixels(50, 26),
        Size = UDim2.new(1, -58, 0, 14),
        FontFace = fonts.regular,
        Text = "@" .. username,
        TextColor3 = palette.text_muted,
        TextSize = 10,
        TextXAlignment = Enum.TextXAlignment.Left,
        TextTruncate = Enum.TextTruncate.AtEnd,
    })

    local content_x = 68 + sidebar_width
    local content = create("Frame", main, {
        BackgroundColor3 = palette.panel,
        Position = pixels(content_x, 0),
        Size = UDim2.new(1, -content_x, 1, 0),
    })

    local header = create("Frame", content, {
        BackgroundTransparency = 1,
        Size = UDim2.new(1, 0, 0, 48),
    })
    local header_hash = create("TextLabel", header, {
        BackgroundTransparency = 1,
        Position = pixels(16, 0),
        Size = pixels(18, 48),
        FontFace = fonts.bold,
        Text = "#",
        TextColor3 = palette.text_muted,
        TextSize = 19,
        TextXAlignment = Enum.TextXAlignment.Center,
    })
    local header_title = create("TextLabel", header, {
        BackgroundTransparency = 1,
        Position = pixels(38, 0),
        Size = UDim2.new(0, 150, 1, 0),
        FontFace = fonts.bold,
        Text = channels[1].name,
        TextColor3 = palette.text,
        TextSize = 14,
        TextXAlignment = Enum.TextXAlignment.Left,
    })
    local header_topic = create("TextLabel", header, {
        BackgroundTransparency = 1,
        Position = pixels(176, 0),
        Size = UDim2.new(1, -300, 1, 0),
        FontFace = fonts.regular,
        Text = channels[1].topic,
        TextColor3 = palette.text_muted,
        TextSize = 11,
        TextXAlignment = Enum.TextXAlignment.Left,
        TextTruncate = Enum.TextTruncate.AtEnd,
    })

    local status_badge = create("TextLabel", header, {
        BackgroundColor3 = palette.user_bar,
        AnchorPoint = Vector2.new(1, 0.5),
        Position = UDim2.new(1, -48, 0.5, 0),
        Size = pixels(76, 22),
        FontFace = fonts.medium,
        Text = "Offline",
        TextColor3 = palette.amber,
        TextSize = 10,
    })
    round(status_badge, 6)

    local close_btn = create("TextButton", header, {
        BackgroundColor3 = palette.user_bar,
        AnchorPoint = Vector2.new(1, 0.5),
        Position = UDim2.new(1, -12, 0.5, 0),
        Size = pixels(28, 28),
        FontFace = fonts.bold,
        Text = "×",
        TextColor3 = palette.text_dim,
        TextSize = 16,
    })
    round(close_btn, 7)

    create("Frame", content, {
        BackgroundColor3 = palette.rail,
        Position = pixels(0, 48),
        Size = UDim2.new(1, 0, 0, 1),
    })

    local feed_host = create("Frame", content, {
        BackgroundTransparency = 1,
        Position = pixels(0, 49),
        Size = UDim2.new(1, 0, 1, -116),
    })

    local input_wrap = create("Frame", content, {
        BackgroundColor3 = palette.input,
        AnchorPoint = Vector2.new(0, 1),
        Position = UDim2.new(0, 14, 1, -14),
        Size = UDim2.new(1, -28, 0, 42),
    })
    round(input_wrap, 8)

    local input_box = create("TextBox", input_wrap, {
        BackgroundTransparency = 1,
        Position = pixels(14, 0),
        Size = UDim2.new(1, -90, 1, 0),
        FontFace = fonts.regular,
        Text = "",
        PlaceholderText = "Message #" .. channels[1].name,
        PlaceholderColor3 = palette.text_muted,
        TextColor3 = palette.text,
        TextSize = 13,
        TextXAlignment = Enum.TextXAlignment.Left,
        ClearTextOnFocus = false,
        ClipsDescendants = true,
    })

    local send_btn = create("TextButton", input_wrap, {
        BackgroundColor3 = palette.blurple,
        AnchorPoint = Vector2.new(1, 0.5),
        Position = UDim2.new(1, -8, 0.5, 0),
        Size = pixels(64, 28),
        FontFace = fonts.bold,
        Text = "Send",
        TextColor3 = palette.text,
        TextSize = 12,
    })
    round(send_btn, 6)

    local launcher = create("TextButton", screen, {
        BackgroundColor3 = palette.blurple,
        Position = pixels(18, 120),
        Size = pixels(46, 46),
        FontFace = fonts.bold,
        Text = "M",
        TextColor3 = palette.text,
        TextSize = 18,
        Visible = is_touch,
    })
    round(launcher, 23)

    local api = {
        screen = screen,
        main = main,
        active_channel = channels[1].id,
        is_open = true,
        connections = {},
        send_handlers = {},
        feeds = {},
        buttons = {},
        meta = {},
    }

    local function push_message(channel_id, msg)
        local feed_data = api.feeds[channel_id]
        if not feed_data then return end
        local scroll = feed_data.scroll
        local author = tostring(msg.author or display_name)
        local text = tostring(msg.text or "")
        local stamp = tostring(msg.time or current_time())
        local color = msg.color or palette.blurple

        local row = create("Frame", scroll, {
            BackgroundColor3 = palette.hover,
            BackgroundTransparency = 1,
            Size = UDim2.new(1, 0, 0, 0),
            AutomaticSize = Enum.AutomaticSize.Y,
        })
        create("UIPadding", row, {
            PaddingTop = UDim.new(0, 6),
            PaddingBottom = UDim.new(0, 6),
            PaddingLeft = UDim.new(0, 14),
            PaddingRight = UDim.new(0, 14),
        })
        row.MouseEnter:Connect(function()
            row.BackgroundTransparency = 0.45
        end)
        row.MouseLeave:Connect(function()
            row.BackgroundTransparency = 1
        end)

        local msg_avatar = create("Frame", row, {
            BackgroundColor3 = color,
            Position = pixels(0, 2),
            Size = pixels(36, 36),
        })
        round(msg_avatar, 18)
        create("TextLabel", msg_avatar, {
            BackgroundTransparency = 1,
            Size = UDim2.fromScale(1, 1),
            FontFace = fonts.bold,
            Text = string.upper(string.sub(author, 1, 1)),
            TextColor3 = palette.text,
            TextSize = 15,
        })

        local body_wrap = create("Frame", row, {
            BackgroundTransparency = 1,
            Position = pixels(48, 0),
            Size = UDim2.new(1, -48, 0, 0),
            AutomaticSize = Enum.AutomaticSize.Y,
        })
        create("UIListLayout", body_wrap, { Padding = UDim.new(0, 2) })
        create("TextLabel", body_wrap, {
            BackgroundTransparency = 1,
            Size = UDim2.new(1, 0, 0, 16),
            RichText = true,
            FontFace = fonts.bold,
            Text = string.format(
                '%s  <font color="#949BA4" size="10">%s</font>',
                escape_rich_text(author),
                stamp
            ),
            TextColor3 = palette.text,
            TextSize = 13,
            TextXAlignment = Enum.TextXAlignment.Left,
        })
        local body = create("TextLabel", body_wrap, {
            BackgroundTransparency = 1,
            Size = UDim2.new(1, 0, 0, 0),
            AutomaticSize = Enum.AutomaticSize.Y,
            FontFace = fonts.regular,
            Text = text,
            TextColor3 = palette.text_dim,
            TextSize = 13,
            TextWrapped = true,
            TextXAlignment = Enum.TextXAlignment.Left,
        })

        if text == "" then body.Visible = false end
        local picture = msg.has_image and create("ImageLabel", body_wrap, {
            BackgroundTransparency = 1,
            Size = pixels(220, 160),
            ScaleType = Enum.ScaleType.Fit,
        })

        task.defer(function()
            scroll.CanvasPosition = Vector2.new(0, math.max(feed_data.layout.AbsoluteContentSize.Y, 0))
        end)
        return { row = row, body = body, picture = picture }
    end

    local function set_channel(channel_id)
        local info = api.meta[channel_id]
        if not info then return end
        api.active_channel = channel_id
        for id, feed_data in api.feeds do
            feed_data.scroll.Visible = id == channel_id
        end
        for id, btn in api.buttons do
            local active = id == channel_id
            tween(btn, 0.12, {
                BackgroundTransparency = active and 0 or 1,
                TextColor3 = active and palette.text or palette.text_muted,
            })
        end
        header_hash.Text = "#"
        header_title.Text = info.name
        header_topic.Text = info.topic
        input_box.PlaceholderText = "Message #" .. info.name
    end

    for index, info in channels do
        api.meta[info.id] = info
        local btn = create("TextButton", channel_host, {
            BackgroundColor3 = palette.active,
            BackgroundTransparency = index == 1 and 0 or 1,
            LayoutOrder = index,
            Size = UDim2.new(1, 0, 0, 34),
            FontFace = fonts.medium,
            Text = "  #  " .. info.label,
            TextColor3 = index == 1 and palette.text or palette.text_muted,
            TextSize = 12,
            TextXAlignment = Enum.TextXAlignment.Left,
            TextTruncate = Enum.TextTruncate.AtEnd,
        })
        round(btn, 6)
        btn.MouseEnter:Connect(function()
            if api.active_channel ~= info.id then
                btn.BackgroundTransparency = 0.55
            end
        end)
        btn.MouseLeave:Connect(function()
            if api.active_channel ~= info.id then
                btn.BackgroundTransparency = 1
            end
        end)
        btn.Activated:Connect(function()
            set_channel(info.id)
        end)
        api.buttons[info.id] = btn

        local scroll = create("ScrollingFrame", feed_host, {
            BackgroundTransparency = 1,
            Size = UDim2.fromScale(1, 1),
            CanvasSize = pixels(0, 0),
            ScrollBarThickness = 4,
            ScrollBarImageColor3 = palette.rail,
            Visible = index == 1,
        })
        local layout = create("UIListLayout", scroll, {
            Padding = UDim.new(0, 2),
            SortOrder = Enum.SortOrder.LayoutOrder,
        })
        create("UIPadding", scroll, {
            PaddingTop = UDim.new(0, 8),
            PaddingBottom = UDim.new(0, 8),
        })
        layout:GetPropertyChangedSignal("AbsoluteContentSize"):Connect(function()
            scroll.CanvasSize = pixels(0, layout.AbsoluteContentSize.Y + 16)
        end)
        api.feeds[info.id] = { scroll = scroll, layout = layout }

        push_message(info.id, {
            author = "System",
            text = "Добро пожаловать в #" .. info.name .. ". Администратор видит все сообщения, сервер хранит до 1000 сообщений и 10 фото. Ссылка https на картинку отправится как фото.",
            color = palette.green,
        })
    end

    local function submit_message()
        local text = input_box.Text:gsub("^%s+", ""):gsub("%s+$", "")
        if text == "" then return end
        input_box.Text = ""
        for _, handler in api.send_handlers do
            task.spawn(handler, api.active_channel, text)
        end
    end

    send_btn.Activated:Connect(submit_message)
    input_box.FocusLost:Connect(function(enter_pressed)
        if enter_pressed then submit_message() end
    end)

    local function set_visible(visible)
        api.is_open = visible == true
        main.Visible = api.is_open
        launcher.Visible = is_touch or not api.is_open
    end

    close_btn.Activated:Connect(function()
        set_visible(false)
    end)
    launcher.Activated:Connect(function()
        set_visible(not api.is_open)
    end)

    for _, conn in bind_drag(header, main) do
        table.insert(api.connections, conn)
    end
    for _, conn in bind_drag(server_header, main) do
        table.insert(api.connections, conn)
    end
    for _, conn in bind_drag(launcher, launcher) do
        table.insert(api.connections, conn)
    end
    table.insert(api.connections, user_input_service.InputBegan:Connect(function(input, processed)
        if not processed and input.KeyCode == toggle_key then
            set_visible(not api.is_open)
        end
    end))

    function api:OnSend(handler)
        if type(handler) == "function" then
            table.insert(self.send_handlers, handler)
        end
    end

    function api:PushMessage(channel_id, msg)
        return push_message(channel_id, msg)
    end

    function api:SetChannel(channel_id)
        set_channel(channel_id)
    end

    function api:SetStatus(text, is_online)
        status_badge.Text = tostring(text or (is_online and "Online" or "Offline"))
        status_badge.TextColor3 = is_online and palette.green or palette.amber
        status_dot.BackgroundColor3 = is_online and palette.green or palette.amber
        user_status_label.Text = is_online and "Connected" or ("@" .. username)
    end

    function api:SetVisible(visible)
        set_visible(visible)
    end

    function api:Destroy()
        for _, conn in self.connections do
            pcall(function() conn:Disconnect() end)
        end
        table.clear(self.connections)
        if self.screen then self.screen:Destroy() end
    end

    return api
end

local http = game:GetService("HttpService")
local server_url = "https://project-monterey.vercel.app/api/chat"
local request_function = (syn and syn.request) or http_request or request
local asset_function = getcustomasset or getsynasset
local environment = getgenv and getgenv() or _G
local user_id = tostring(local_player.UserId)

if environment.orbit_chat then environment.orbit_chat:Destroy() end

local chat = create_chat_gui({ Title = "Orbit" })
environment.orbit_chat = chat

local function notify(channel_id, text, color)
    chat:PushMessage(channel_id, { author = "System", text = text, color = color or palette.amber })
end

local function decode(body)
    local ok, data = pcall(http.JSONDecode, http, body)
    return ok and type(data) == "table" and data or nil
end

local function load_tokens()
    if not (isfile and readfile and isfile("Orbit/auth.json")) then return {} end
    return decode(readfile("Orbit/auth.json")) or {}
end

local tokens = load_tokens()

local function store_token(token)
    tokens[user_id] = token
    if not (writefile and makefolder and isfolder) then return end
    if not isfolder("Orbit") then makefolder("Orbit") end
    writefile("Orbit/auth.json", http:JSONEncode(tokens))
end

local function call(path, query, body)
    local parameters = {
        "uid=" .. user_id,
        "name=" .. http:UrlEncode(local_player.Name),
        "display=" .. http:UrlEncode(local_player.DisplayName),
    }
    for key, value in query or {} do
        table.insert(parameters, key .. "=" .. http:UrlEncode(tostring(value)))
    end

    local ok, response = pcall(request_function, {
        Url = server_url .. "/" .. path .. "?" .. table.concat(parameters, "&"),
        Method = body and "POST" or "GET",
        Headers = { ["Content-Type"] = "application/json", ["X-Aether-Token"] = tokens[user_id] or "" },
        Body = body and http:JSONEncode(body) or nil,
    })
    if not ok or not response then return nil, nil end
    return decode(response.Body), response
end

local function register()
    local data = call("auth/register", nil, {})
    if data and data.token then
        store_token(data.token)
        return true
    end
    return false, data
end

local recovery_requested = false

local function request_recovery()
    if recovery_requested then return end
    recovery_requested = true

    local data = call("auth/start", nil, {})
    if not data or not data.code then
        recovery_requested = false
        return
    end

    if setclipboard then setclipboard(data.code) end
    notify(chat.active_channel, "Аккаунт привязан к другому устройству. Вставьте код " .. data.code .. " в описание профиля Roblox, затем напишите /verify")
end

local function verify()
    local data = call("auth/verify", nil, {})
    if data and data.token then
        store_token(data.token)
        recovery_requested = false
        notify(chat.active_channel, "Устройство подтверждено.", palette.green)
        return
    end
    notify(chat.active_channel, data and data.error or "Сервер недоступен.", palette.red)
end

local function load_image(image_id, picture)
    if not (asset_function and writefile and makefolder and isfolder) then return end
    local _, response = call("imgraw", { id = image_id })
    if not response or response.StatusCode ~= 200 then return end

    if not isfolder("Orbit") then makefolder("Orbit") end
    if not isfolder("Orbit/images") then makefolder("Orbit/images") end

    local path = "Orbit/images/" .. image_id:gsub("%W", "") .. (response.Body:sub(2, 4) == "PNG" and ".png" or ".jpg")
    writefile(path, response.Body)
    picture.Image = asset_function(path)
end

local states = {}
for _, info in channels do
    states[info.id] = { last = -1, rows = {}, busy = false }
end

local function apply_event(channel_id, event)
    local state = states[channel_id]
    local entry = state.rows[event.target or event.id]

    if event.type == "delete" then
        if not entry then return end
        entry.row:Destroy()
        state.rows[event.target] = nil
        return
    end

    if event.type == "edit" then
        if not entry then return end
        entry.body.Text = event.text
        entry.body.Visible = event.text ~= ""
        return
    end

    if event.type ~= "msg" or entry then return end

    entry = chat:PushMessage(channel_id, {
        author = event.display,
        text = event.text,
        time = os.date("%H:%M", math.floor(event.ts / 1000)),
        color = tostring(event.uid) == user_id and palette.blurple or palette.active,
        has_image = event.image ~= nil,
    })
    state.rows[event.id] = entry
    if entry.picture then task.spawn(load_image, event.image.id, entry.picture) end
end

local function refresh(channel_id)
    local state = states[channel_id]
    if state.busy then return end
    state.busy = true

    if not tokens[user_id] then
        local registered, failure = register()
        if not registered then
            state.busy = false
            chat:SetStatus("Offline", false)
            if failure and failure.auth then request_recovery() end
            return
        end
    end

    local data, response = call("poll", { room = channel_id, after = state.last, lite = 1 })
    state.busy = false

    if not data or not data.ok then
        chat:SetStatus(response and response.StatusCode == 403 and "Banned" or "Offline", false)
        if data and data.auth then store_token(nil) end
        return
    end

    chat:SetStatus(data.online .. " online", true)
    for _, event in data.messages do
        apply_event(channel_id, event)
    end
    state.last = data.last
end

local function send_message(channel_id, text)
    if text == "/verify" then return verify() end

    local body = { text = text }
    local path = text:lower():gsub("[?#].*$", "")
    local is_image_link = text:match("^https://%S+$") and (path:match("%.png$") or path:match("%.jpe?g$") or path:match("%.gif$"))
    if is_image_link then
        local upload = call("upload", { room = channel_id }, { url = text })
        if upload and upload.ok then body = { text = "", image = upload.id } end
    end

    local data = call("send", { room = channel_id }, body)
    if not data or not data.ok then
        notify(channel_id, data and data.error or "Не удалось отправить сообщение.", palette.red)
        return
    end
    refresh(channel_id)
end

if not request_function then
    notify(chat.active_channel, "Ваш исполнитель не поддерживает HTTP-запросы.", palette.red)
    return chat
end

chat:OnSend(send_message)

task.spawn(function()
    while chat.screen.Parent do
        refresh(chat.active_channel)
        task.wait(4)
    end
end)

return chat
