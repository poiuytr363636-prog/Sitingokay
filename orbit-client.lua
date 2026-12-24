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

    local channel_host = create("ScrollingFrame", sidebar, {
        BackgroundTransparency = 1,
        Position = pixels(8, 84),
        Size = UDim2.new(1, -16, 1, -144),
        CanvasSize = pixels(0, 0),
        AutomaticCanvasSize = Enum.AutomaticSize.Y,
        ScrollBarThickness = 3,
        ScrollBarImageColor3 = palette.rail,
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
        if msg.on_menu then
            local menu = create("TextButton", row, {
                BackgroundColor3 = palette.user_bar,
                AnchorPoint = Vector2.new(1, 0),
                Position = UDim2.fromScale(1, 0),
                Size = pixels(28, 18),
                FontFace = fonts.bold,
                Text = "⋯",
                TextColor3 = palette.text_dim,
                TextSize = 13,
                ZIndex = 3,
            })
            round(menu, 5)
            menu.Activated:Connect(msg.on_menu)
        end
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
        header_hash.Text = info.prefix or "#"
        header_title.Text = info.name
        header_topic.Text = info.topic
        input_box.PlaceholderText = "Message " .. (info.prefix or "#") .. info.name
        if api.on_room_changed then api.on_room_changed(channel_id) end
    end

    local function add_room(info, order)
        if api.meta[info.id] then return end
        api.meta[info.id] = info
        local selected = info.id == api.active_channel
        local button = create("TextButton", channel_host, {
            BackgroundColor3 = palette.active,
            BackgroundTransparency = selected and 0 or 1,
            LayoutOrder = order,
            Size = UDim2.new(1, -4, 0, 34),
            FontFace = fonts.medium,
            Text = "  " .. (info.prefix or "#") .. "  " .. info.label,
            TextColor3 = selected and palette.text or palette.text_muted,
            TextSize = 12,
            TextXAlignment = Enum.TextXAlignment.Left,
            TextTruncate = Enum.TextTruncate.AtEnd,
        })
        round(button, 6)
        button.MouseEnter:Connect(function()
            if api.active_channel ~= info.id then button.BackgroundTransparency = 0.55 end
        end)
        button.MouseLeave:Connect(function()
            if api.active_channel ~= info.id then button.BackgroundTransparency = 1 end
        end)
        button.Activated:Connect(function()
            set_channel(info.id)
        end)
        api.buttons[info.id] = button

        local scroll = create("ScrollingFrame", feed_host, {
            BackgroundTransparency = 1,
            Size = UDim2.fromScale(1, 1),
            CanvasSize = pixels(0, 0),
            ScrollBarThickness = 4,
            ScrollBarImageColor3 = palette.rail,
            Visible = selected,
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
    end

    local function remove_room(channel_id)
        if not api.meta[channel_id] then return end
        if api.active_channel == channel_id then set_channel(channels[1].id) end
        api.buttons[channel_id]:Destroy()
        api.feeds[channel_id].scroll:Destroy()
        api.buttons[channel_id] = nil
        api.feeds[channel_id] = nil
        api.meta[channel_id] = nil
    end

    for index, info in channels do
        add_room(info, index)
        push_message(info.id, {
            author = "System",
            text = "Добро пожаловать в #" .. info.name .. ". Администратор видит все сообщения, включая личные и групповые. Имя, IP, страна и устройство хранятся 3 дня. Ссылка https на картинку отправится как фото.",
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

    api.content = content
    api.sidebar_list = channel_host
    api.header = header

    function api:AddRoom(info, order)
        add_room(info, order)
    end

    function api:ClearRoom(channel_id)
        local feed_data = api.feeds[channel_id]
        if not feed_data then return end
        for _, child in feed_data.scroll:GetChildren() do
            if child:IsA("GuiObject") then child:Destroy() end
        end
    end

    function api:RemoveRoom(channel_id)
        remove_room(channel_id)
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

    function api:IsVisible()
        return self.is_open
    end

    function api:Toggle()
        set_visible(not self.is_open)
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
local own_uid = local_player.UserId

if environment.orbit_chat then environment.orbit_chat:Destroy() end

local chat = create_chat_gui({ Title = "Orbit" })
environment.orbit_chat = chat
if environment.OrbitHidden then chat:SetVisible(false) end

local states = {}
local names = {}
local groups = {}
local friends = {}
local online_users = {}
local incoming_requests = {}
local needs_key = false
local recovery_requested = false
local panel_mode = nil
local blocked = {}
local is_admin = false
local open_message_menu = nil
local poll_count = 0
local group_version = 0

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

local bit = bit32
local band, bxor, bnot, rshift, rrotate, lrotate = bit.band, bit.bxor, bit.bnot, bit.rshift, bit.rrotate, bit.lrotate
local byte, char, concat = string.byte, string.char, table.concat
local MOD = 4294967296

local function add32(...)
    local sum = 0
    for index = 1, select("#", ...) do sum = sum + (select(index, ...) or 0) end
    return sum % MOD
end

local SHA_K = {
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
}

local function sha256(message)
    local bytes = { byte(message, 1, #message) }
    local length = #bytes
    bytes[length + 1] = 0x80
    while #bytes % 64 ~= 56 do bytes[#bytes + 1] = 0 end
    local high = math.floor(length / 536870912)
    local low = (length * 8) % MOD
    for shift = 3, 0, -1 do bytes[#bytes + 1] = math.floor(high / 2 ^ (shift * 8)) % 256 end
    for shift = 3, 0, -1 do bytes[#bytes + 1] = math.floor(low / 2 ^ (shift * 8)) % 256 end

    local h0, h1, h2, h3 = 0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a
    local h4, h5, h6, h7 = 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    local w = {}
    for chunk = 1, #bytes, 64 do
        for index = 1, 16 do
            local offset = chunk + index * 4 - 4
            w[index] = bytes[offset] * 0x1000000 + bytes[offset + 1] * 0x10000 + bytes[offset + 2] * 0x100 + bytes[offset + 3]
        end
        for index = 17, 64 do
            local x, y = w[index - 15], w[index - 2]
            local s0 = bxor(rrotate(x, 7), rrotate(x, 18), rshift(x, 3))
            local s1 = bxor(rrotate(y, 17), rrotate(y, 19), rshift(y, 10))
            w[index] = add32(w[index - 16], s0, w[index - 7], s1)
        end
        local a, b, c, d, e, f, g, h = h0, h1, h2, h3, h4, h5, h6, h7
        for index = 1, 64 do
            local S1 = bxor(rrotate(e, 6), rrotate(e, 11), rrotate(e, 25))
            local ch = bxor(band(e, f), band(bnot(e), g))
            local temp1 = add32(h, S1, ch, SHA_K[index], w[index])
            local S0 = bxor(rrotate(a, 2), rrotate(a, 13), rrotate(a, 22))
            local maj = bxor(band(a, b), band(a, c), band(b, c))
            local temp2 = add32(S0, maj)
            h, g, f, e, d, c, b, a = g, f, e, add32(d, temp1), c, b, a, add32(temp1, temp2)
        end
        h0, h1, h2, h3 = add32(h0, a), add32(h1, b), add32(h2, c), add32(h3, d)
        h4, h5, h6, h7 = add32(h4, e), add32(h5, f), add32(h6, g), add32(h7, h)
    end

    local out = {}
    for index, value in { h0, h1, h2, h3, h4, h5, h6, h7 } do
        out[index] = char(math.floor(value / 0x1000000) % 256, math.floor(value / 0x10000) % 256, math.floor(value / 0x100) % 256, value % 256)
    end
    return concat(out)
end

local function hmac(key, message)
    if #key > 64 then key = sha256(key) end
    key = key .. string.rep("\0", 64 - #key)
    local inner, outer = {}, {}
    for index = 1, 64 do
        local value = byte(key, index)
        inner[index] = char(bxor(value, 0x36))
        outer[index] = char(bxor(value, 0x5c))
    end
    return sha256(concat(outer) .. sha256(concat(inner) .. message))
end

local function chacha(key, nonce, counter, message)
    local function word(chunk, index)
        return byte(chunk, index) + byte(chunk, index + 1) * 0x100 + byte(chunk, index + 2) * 0x10000 + byte(chunk, index + 3) * 0x1000000
    end
    local state = { 0x61707865, 0x3320646e, 0x79622d32, 0x6b206574 }
    for index = 0, 7 do state[#state + 1] = word(key, index * 4 + 1) end
    state[#state + 1] = counter
    for index = 0, 2 do state[#state + 1] = word(nonce, index * 4 + 1) end

    local function quarter(values, a, b, c, d)
        values[a] = add32(values[a], values[b]); values[d] = lrotate(bxor(values[d], values[a]), 16)
        values[c] = add32(values[c], values[d]); values[b] = lrotate(bxor(values[b], values[c]), 12)
        values[a] = add32(values[a], values[b]); values[d] = lrotate(bxor(values[d], values[a]), 8)
        values[c] = add32(values[c], values[d]); values[b] = lrotate(bxor(values[b], values[c]), 7)
    end

    local function scramble(values)
        for _ = 1, 10 do
            quarter(values, 1, 5, 9, 13)
            quarter(values, 2, 6, 10, 14)
            quarter(values, 3, 7, 11, 15)
            quarter(values, 4, 8, 12, 16)
            quarter(values, 1, 6, 11, 16)
            quarter(values, 2, 7, 12, 13)
            quarter(values, 3, 8, 9, 14)
            quarter(values, 4, 5, 10, 15)
        end
    end

    local working = {}
    for index = 1, 16 do working[index] = state[index] end
    local blocks, offset = {}, 1
    while offset <= #message do
        scramble(working)
        local keystream = {}
        for index = 1, 16 do
            local value = add32(working[index], state[index])
            keystream[index] = char(value % 256, math.floor(value / 0x100) % 256, math.floor(value / 0x10000) % 256, math.floor(value / 0x1000000) % 256)
        end
        local stream = concat(keystream)
        local slice = message:sub(offset, offset + 63)
        local output = {}
        for index = 1, #slice do output[index] = char(bxor(byte(slice, index), byte(stream, index))) end
        blocks[#blocks + 1] = concat(output)
        offset = offset + 64
        state[13] = add32(state[13], 1)
        for index = 1, 16 do working[index] = state[index] end
    end
    return concat(blocks)
end

local ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"

local function base64_encode(value)
    local out, buffer, bits = {}, 0, 0
    for index = 1, #value do
        buffer = buffer * 256 + byte(value, index)
        bits = bits + 8
        while bits >= 6 do
            bits = bits - 6
            out[#out + 1] = ALPHABET:sub(math.floor(buffer / 2 ^ bits) % 64 + 1, math.floor(buffer / 2 ^ bits) % 64 + 1)
        end
        buffer = buffer % 2 ^ bits
    end
    if bits > 0 then
        local symbol = math.floor(buffer * 2 ^ (6 - bits)) % 64 + 1
        out[#out + 1] = ALPHABET:sub(symbol, symbol)
    end
    return concat(out)
end

local function base64_decode(value)
    local out, buffer, bits = {}, 0, 0
    for index = 1, #value do
        local symbol = ALPHABET:find(value:sub(index, index), 1, true)
        if symbol then
            buffer = buffer * 64 + (symbol - 1)
            bits = bits + 6
            if bits >= 8 then
                bits = bits - 8
                out[#out + 1] = char(math.floor(buffer / 2 ^ bits) % 256)
                buffer = buffer % 2 ^ bits
            end
        end
    end
    return concat(out)
end

local function hex(value)
    return (value:gsub(".", function(character) return string.format("%02x", byte(character)) end))
end

-- Orbit Shield: запросы игрока подписываются HMAC-SHA256 и шифруются ChaCha20,
-- сервер принимает только свежие запросы с верной подписью и без повторов.
local shield_probe = {
    sha = "b17c9309b82bb851403daa89e99e681a6221026e7e40e76b31f44257226081f9",
    mac = "17bf586a71e20202bb1a5cabd81d61caca78c259a3879c9a744b52b1b374df94",
    chacha = "7f489378b5a637f55847e7d15010b0f5f7b4",
}

local function shield_secret(token)
    if type(token) ~= "string" then return nil end
    local secret = token:match("^[^%.]+%.([%w%-_]+)$")
    if secret and #secret >= 32 then return secret end
    return nil
end

-- Ключи второй версии: из секрета сессии сначала выводится корневой ключ,
-- а из него четыре независимых — на строку запроса, тело, подпись и ответ.
local shield_key_from, shield_key_cache = nil, nil
local function shield_keys(secret)
    if shield_key_from == secret then return shield_key_cache end
    local root = hmac(secret, "orbit-v2-root")
    shield_key_cache = {
        query = hmac(root, "orbit-v2-query"),
        body = hmac(root, "orbit-v2-body"),
        mac = hmac(root, "orbit-v2-mac"),
        response = hmac(root, "orbit-v2-response"),
    }
    shield_key_from = secret
    return shield_key_cache
end

local request_counter = 0
local function shield_nonce()
    request_counter += 1
    local seed = ""
    local ok, guid = pcall(function() return http:GenerateGUID(false) end)
    seed = tostring(ok and guid or "") .. tostring(request_counter) .. tostring(os.time()) .. tostring(os.clock())
    return sha256(seed):sub(1, 12)
end

local tamper = {}
local reported_tamper = false

local function source_of(fn)
    if type(debug) ~= "table" or type(debug.info) ~= "function" then return "" end
    local ok, value = pcall(debug.info, fn, "s")
    return ok and type(value) == "string" and value or ""
end

local watch = {
    request = source_of(http.RequestAsync),
    encode = source_of(http.JSONEncode),
    decode = source_of(http.JSONDecode),
    time = source_of(os.time),
    crypt = source_of(sha256),
}
local function metafn(name)
    local ok, value = pcall(function()
        local meta = getmetatable(game)
        return type(meta) == "table" and rawget(meta, name) or nil
    end)
    return ok and source_of(value) or ""
end
watch.namecall, watch.index = metafn("__namecall"), metafn("__index")

local function inspect(full)
    if source_of(http.RequestAsync) ~= watch.request then tamper["подмена HttpService"] = true end
    if source_of(http.JSONEncode) ~= watch.encode then tamper["подмена кодирования JSON"] = true end
    if source_of(http.JSONDecode) ~= watch.decode then tamper["подмена разбора JSON"] = true end
    if source_of(os.time) ~= watch.time then tamper["подмена времени"] = true end
    if source_of(sha256) ~= watch.crypt then tamper["подмена криптографии"] = true end
    if metafn("__namecall") ~= watch.namecall then tamper["хук вызовов Roblox"] = true end
    if metafn("__index") ~= watch.index then tamper["хук обращения к Roblox"] = true end
    if not full then return end
    local verified = pcall(function()
        if hex(sha256("orbit-shield")) ~= shield_probe.sha then error("sha") end
        if hex(hmac("orbit-key", "orbit-message")) ~= shield_probe.mac then error("mac") end
        local key, nonce = "", ""
        for index = 0, 31 do key ..= string.char(index) end
        for index = 0, 11 do nonce ..= string.char(index) end
        if hex(chacha(key, nonce, 0, "orbit-chacha-probe")) ~= shield_probe.chacha then error("chacha") end
    end)
    if not verified then tamper["сломанные шифры"] = true end
end

local function shield_flags()
    local list = {}
    for name in tamper do list[#list + 1] = name end
    return list
end

local function open_response(data, seal)
    if not seal or type(data) ~= "table" or type(data.r) ~= "string" then return data end
    local ok, opened = pcall(function()
        local nonce_two = sha256(seal.key .. "\n" .. seal.nonce_text):sub(1, 12)
        return decode(chacha(seal.key, nonce_two, 0, base64_decode(data.r)))
    end)
    if ok and type(opened) == "table" then return opened end
    tamper["испорченный ответ сервера"] = true
    return nil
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

    local method = body and "POST" or "GET"
    local token = tokens[user_id]
    local headers = { ["Content-Type"] = "application/json", ["X-Aether-Token"] = token or "" }
    local raw = body and http:JSONEncode(body) or nil
    local url = server_url .. "/" .. path .. "?" .. table.concat(parameters, "&")
    local seal = nil
    local secret = shield_secret(token)
    if secret then
        local ok, packed = pcall(function()
            local keys = shield_keys(secret)
            local nonce = shield_nonce()
            local nonce_text = base64_encode(nonce)
            local stamp = tostring(os.time())
            local sealed_query = base64_encode(chacha(keys.query, nonce, 0, table.concat(parameters, "&")))
            local sealed_body, wire = "", nil
            if raw then
                sealed_body = base64_encode(chacha(keys.body, nonce, 1, raw))
                wire = http:JSONEncode({ e = sealed_body })
            end
            headers["X-Aether-Shield"] = "2"
            headers["X-Aether-Time"] = stamp
            headers["X-Aether-Nonce"] = nonce_text
            headers["X-Aether-Mac"] = hex(hmac(keys.mac, method .. "\n" .. path .. "\n" .. stamp .. "\n" .. nonce_text .. "\n" .. hex(sha256(sealed_query .. "|" .. sealed_body))))
            return {
                url = server_url .. "/" .. path .. "?x=" .. sealed_query,
                body = wire,
                nonce_text = nonce_text,
                key = keys.response,
            }
        end)
        if ok and packed then
            seal = packed
            url = packed.url
            raw = packed.body
        else
            tamper["сбой шифрования"] = true
        end
    end

    inspect(request_counter % 15 == 0)

    local ok, response = pcall(request_function, {
        Url = url,
        Method = method,
        Headers = headers,
        Body = raw,
    })
    if not ok or not response then return nil, nil end
    local data = open_response(decode(response.Body), seal)

    if not reported_tamper and next(tamper) ~= nil then
        reported_tamper = true
        pcall(function() call("shield/report", nil, { flags = shield_flags() }) end)
    end
    return data, response
end

local function upgrade_shield()
    local token = tokens[user_id]
    if type(token) ~= "string" or token == "" or shield_secret(token) then return end
    local data = call("auth/shield", nil, {})
    if data and data.token then store_token(data.token) end
end

upgrade_shield()

local key_screen = create("Frame", chat.main, {
    BackgroundColor3 = palette.panel,
    Size = UDim2.fromScale(1, 1),
    Visible = false,
    Active = true,
    ZIndex = 20,
})

local function key_element(class_name, position_y, height, props)
    props.AnchorPoint = Vector2.new(0.5, 0.5)
    props.Position = UDim2.new(0.5, 0, 0.5, position_y)
    props.Size = UDim2.new(0.7, 0, 0, height)
    props.ZIndex = 21
    local element = create(class_name, key_screen, props)
    round(element, 8)
    return element
end

key_element("TextLabel", -90, 56, { BackgroundTransparency = 1, FontFace = fonts.bold, Text = "Введите ключ из Discord\nКнопка Chat Key у бота в Discord", TextColor3 = palette.text, TextSize = 14, TextWrapped = true })
local key_box = key_element("TextBox", -30, 42, { BackgroundColor3 = palette.input, Text = "", PlaceholderText = "orbit-…", PlaceholderColor3 = palette.text_muted, TextColor3 = palette.text, TextSize = 13, ClearTextOnFocus = false, ClipsDescendants = true })
local key_button = key_element("TextButton", 24, 38, { BackgroundColor3 = palette.blurple, FontFace = fonts.bold, Text = "Активировать", TextColor3 = palette.text, TextSize = 13 })
local key_status = key_element("TextLabel", 70, 36, { BackgroundTransparency = 1, Text = "", TextColor3 = palette.amber, TextSize = 12, TextWrapped = true })

local key_close = create("TextButton", key_screen, {
    BackgroundColor3 = palette.user_bar,
    AnchorPoint = Vector2.new(1, 0),
    Position = UDim2.new(1, -12, 0, 10),
    Size = pixels(28, 28),
    FontFace = fonts.bold,
    Text = "×",
    TextColor3 = palette.text_dim,
    TextSize = 16,
    ZIndex = 21,
})
round(key_close, 7)
key_close.Activated:Connect(function()
    chat:SetVisible(false)
end)

local function show_key_screen(message)
    store_token(nil)
    needs_key = true
    key_screen.Visible = true
    key_status.Text = message or ""
    chat:SetStatus("Нужен ключ", false)
end

local function register()
    local data = call("auth/register", nil, {})
    if data and data.token then
        store_token(data.token)
        return true
    end
    return false, data
end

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
    if data and data.auth == "expired" then recovery_requested = false end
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

local function room_state(channel_id)
    local state = states[channel_id]
    if state then return state end
    state = { last = -1, rows = {}, busy = false }
    states[channel_id] = state
    return state
end

local function apply_event(channel_id, state, event)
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

    if event.type ~= "msg" or entry or blocked[event.uid] then return end

    names[event.uid] = event.display
    entry = chat:PushMessage(channel_id, {
        author = event.admin and "★ " .. event.display or event.display,
        text = event.text,
        time = os.date("%H:%M", math.floor(event.ts / 1000)),
        color = event.admin and palette.red or event.uid == own_uid and palette.blurple or palette.active,
        has_image = event.image ~= nil,
        on_menu = event.uid > 0 and function()
            open_message_menu(channel_id, event)
        end or nil,
    })
    if not entry then return end
    entry.uid = event.uid
    state.rows[event.id] = entry
    if entry.picture then task.spawn(load_image, event.image.id, entry.picture) end
end

local function direct_room(peer)
    return string.format("dm:%d|%d", math.min(own_uid, peer), math.max(own_uid, peer))
end

local function ensure_room(channel_id, prefix, title, topic, order, unread)
    chat:AddRoom({ id = channel_id, name = title, label = title, topic = topic, prefix = prefix }, order)
    local suffix = unread > 0 and channel_id ~= chat.active_channel and "  (" .. unread .. ")" or ""
    chat.buttons[channel_id].Text = "  " .. prefix .. "  " .. title .. suffix
end

local function open_direct(peer, display)
    names[peer] = display
    ensure_room(direct_room(peer), "@", display, "Личные сообщения", 200, 0)
    chat:SetChannel(direct_room(peer))
end

local function apply_social(data, version)
    for _, user in data.users or {} do
        names[user.uid] = user.display
    end
    online_users = data.users or online_users
    incoming_requests = data.fr and data.fr.incoming or incoming_requests
    if data.fr and data.fr.blocked then
        table.clear(blocked)
        for _, uid in data.fr.blocked do
            blocked[uid] = true
        end
    end

    for _, peer in data.dms or {} do
        names[peer.uid] = peer.display
        ensure_room(direct_room(peer.uid), "@", peer.display, "Личные сообщения", 200, peer.unread)
    end

    if not data.groups or version ~= group_version then return end
    local present = {}
    for _, group in data.groups do
        local channel_id = "grp:" .. group.id
        present[channel_id] = true
        groups[channel_id] = group
        ensure_room(channel_id, "&", group.name, "Участников: " .. #group.members, 300, group.unread)
    end
    for channel_id in groups do
        if not present[channel_id] then
            groups[channel_id] = nil
            states[channel_id] = nil
            chat:RemoveRoom(channel_id)
        end
    end
end

local people_button = nil
local admin_button = nil

local function refresh(channel_id, full)
    if needs_key then return end
    local state = room_state(channel_id)
    if state.busy then return end
    state.busy = true

    if not tokens[user_id] then
        local registered, failure = register()
        if not registered then
            state.busy = false
            chat:SetStatus("Offline", false)
            if failure and failure.auth == "key" then return show_key_screen() end
            if failure and failure.auth then request_recovery() end
            return
        end
    end

    local version = group_version
    local data, response = call("poll", { room = channel_id, after = state.last, lite = not full and 1 or nil, seen = 1 })
    state.busy = false

    if not data or not data.ok then
        if data and data.auth == "key" then return show_key_screen(data.error) end
        if data and data.auth then store_token(nil) end
        if data and data.removed then
            groups[channel_id] = nil
            states[channel_id] = nil
            return chat:RemoveRoom(channel_id)
        end
        chat:SetStatus(response and response.StatusCode == 403 and "Banned" or "Offline", false)
        return
    end

    if full then
        is_admin = data.admin == true
        admin_button.Visible = is_admin
    end
    chat:SetStatus(data.online .. " online", true)
    if full then
        apply_social(data, version)
        people_button.Text = #incoming_requests > 0 and "Друзья (" .. #incoming_requests .. ")" or "Друзья"
    end
    if not chat.meta[channel_id] then return end
    for _, event in data.messages do
        apply_event(channel_id, state, event)
    end
    state.last = data.last
end

local panel = create("Frame", chat.content, {
    BackgroundColor3 = palette.panel,
    Position = pixels(0, 49),
    Size = UDim2.new(1, 0, 1, -49),
    Visible = false,
    Active = true,
    ZIndex = 10,
})
local panel_list = create("ScrollingFrame", panel, {
    BackgroundTransparency = 1,
    Position = pixels(14, 8),
    Size = UDim2.new(1, -28, 1, -16),
    CanvasSize = pixels(0, 0),
    AutomaticCanvasSize = Enum.AutomaticSize.Y,
    ScrollBarThickness = 4,
    ZIndex = 10,
})
create("UIListLayout", panel_list, { Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder })

local row_order = 0

local function panel_row(title, color)
    row_order += 1
    local row = create("Frame", panel_list, { BackgroundTransparency = 1, Size = UDim2.new(1, -8, 0, 30), LayoutOrder = row_order, ZIndex = 10 })
    create("TextLabel", row, {
        BackgroundTransparency = 1,
        Size = UDim2.new(1, -200, 1, 0),
        FontFace = fonts.medium,
        Text = title,
        TextColor3 = color or palette.text,
        TextSize = 13,
        TextXAlignment = Enum.TextXAlignment.Left,
        TextTruncate = Enum.TextTruncate.AtEnd,
        ZIndex = 11,
    })
    local actions = create("Frame", row, { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), ZIndex = 10 })
    create("UIListLayout", actions, { FillDirection = Enum.FillDirection.Horizontal, HorizontalAlignment = Enum.HorizontalAlignment.Right, Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder })
    return actions
end

local function action_button(parent, title, color, handler)
    local button = create("TextButton", parent, { BackgroundColor3 = color, Size = pixels(92, 28), FontFace = fonts.bold, Text = title, TextColor3 = palette.text, TextSize = 11, ZIndex = 12 })
    round(button, 6)
    button.Activated:Connect(function()
        handler(button)
    end)
    return button
end

local function clear_panel()
    row_order = 0
    for _, child in panel_list:GetChildren() do
        if child:IsA("GuiObject") then child:Destroy() end
    end
end

local function close_panel()
    panel_mode = nil
    panel.Visible = false
end

local function perform(path, body, query)
    local data = call(path, query, body)
    if data and data.ok then return data end
    if data and data.auth == "key" then return show_key_screen(data.error) end
    notify(chat.active_channel, data and data.error or "Сервер недоступен.", palette.red)
end

local open_people

local function hide_messages(uid)
    for _, state in states do
        for id, entry in state.rows do
            if entry.uid ~= uid then continue end
            entry.row:Destroy()
            state.rows[id] = nil
        end
    end
end

local function friend_action(action, uid, stay)
    local data = perform("friend/" .. action, { uid = uid })
    if data then
        if action == "block" then
            blocked[uid] = true
            hide_messages(uid)
        end
        if action == "unblock" then
            blocked[uid] = nil
            for channel_id in states do
                chat:ClearRoom(channel_id)
            end
            states = {}
            task.spawn(refresh, chat.active_channel, true)
        end
        if data.text then notify(chat.active_channel, data.text, palette.green) end
    end
    if not stay then open_people() end
end

local function person_row(user, color, extra_title, extra_color, extra)
    local actions = panel_row((user.online and "● " or "○ ") .. user.display .. "  @" .. user.name, color)
    action_button(actions, "Написать", palette.blurple, function()
        close_panel()
        open_direct(user.uid, user.display)
    end)
    action_button(actions, extra_title, extra_color, extra)
end

local function search_box(known)
    row_order += 1
    local box = create("TextBox", panel_list, { BackgroundColor3 = palette.input, Size = UDim2.new(1, -8, 0, 34), LayoutOrder = row_order, Text = "", PlaceholderText = "Найти игрока по нику и нажать Enter", PlaceholderColor3 = palette.text_muted, TextColor3 = palette.text, TextSize = 13, ClearTextOnFocus = false, ZIndex = 11 })
    round(box, 8)
    box.FocusLost:Connect(function(enter_pressed)
        if not enter_pressed or box.Text == "" then return end
        local data = perform("users", nil, { q = box.Text })
        if not data or panel_mode ~= "people" then return end
        clear_panel()
        panel_row("Найдено: " .. #data.users, palette.text_muted)
        for _, user in data.users do
            if user.uid == own_uid then continue end
            if known[user.uid] then
                person_row(user, palette.text, "Удалить", palette.red, function() friend_action("remove", user.uid) end)
            else
                person_row(user, palette.text, "В друзья", palette.green, function() friend_action("request", user.uid) end)
            end
        end
        action_button(panel_row(""), "Назад", palette.active, function() open_people() end)
    end)
end

function open_people()
    panel_mode = "people"
    panel.Visible = true
    local data = perform("friends")
    if not data or panel_mode ~= "people" then return end
    friends = data.friends
    clear_panel()

    local known = {}
    for _, user in friends do
        known[user.uid] = true
        names[user.uid] = user.display
    end
    search_box(known)

    panel_row("Заявки в друзья: " .. #data.incoming, palette.text_muted)
    for _, user in data.incoming do
        local actions = panel_row(user.display .. "  @" .. user.name)
        action_button(actions, "Принять", palette.green, function() friend_action("accept", user.uid) end)
        action_button(actions, "Отклонить", palette.red, function() friend_action("decline", user.uid) end)
    end

    panel_row("Друзья: " .. #friends, palette.text_muted)
    for _, user in friends do
        person_row(user, user.online and palette.green or palette.text_dim, "Удалить", palette.red, function() friend_action("remove", user.uid) end)
    end

    panel_row("Отправленные заявки: " .. #data.outgoing, palette.text_muted)
    for _, user in data.outgoing do
        action_button(panel_row(user.display .. "  @" .. user.name), "Отменить", palette.active, function() friend_action("cancel", user.uid) end)
    end

    panel_row("Сейчас в чате", palette.text_muted)
    for _, user in online_users do
        if user.uid == own_uid or known[user.uid] or blocked[user.uid] then continue end
        local actions = panel_row(user.display .. "  @" .. user.name)
        action_button(actions, "Написать", palette.blurple, function()
            close_panel()
            open_direct(user.uid, user.display)
        end)
        action_button(actions, "В друзья", palette.green, function() friend_action("request", user.uid) end)
    end

    panel_row("Заблокированные: " .. #data.blocked, palette.text_muted)
    for _, user in data.blocked do
        action_button(panel_row(user.display .. "  @" .. user.name), "Разблокировать", palette.active, function() friend_action("unblock", user.uid) end)
    end
end

function open_message_menu(channel_id, event)
    panel_mode = "message"
    panel.Visible = true
    clear_panel()
    panel_row(event.display .. ": " .. event.text, palette.text_muted)

    local own = event.uid == own_uid
    local function delete_message()
        if not perform("delete", { id = event.id }, { room = channel_id }) then return end
        close_panel()
        refresh(channel_id, false)
    end

    if own or is_admin then
        action_button(panel_row("Удалить это сообщение"), "Удалить", palette.red, delete_message)
    end
    if not own then
        action_button(panel_row("Личное сообщение"), "Написать", palette.blurple, function()
            close_panel()
            open_direct(event.uid, event.display)
        end)
        action_button(panel_row("Добавить в друзья"), "В друзья", palette.green, function()
            close_panel()
            friend_action("request", event.uid, true)
        end)
        action_button(panel_row("Не видеть этого игрока"), "Блок", palette.red, function()
            close_panel()
            friend_action("block", event.uid, true)
        end)
    end

    if is_admin and not own then
        local function punish(title, action, minutes)
            if not perform("admin/" .. action, { uid = event.uid, minutes = minutes }) then return end
            notify(channel_id, "Готово: " .. title .. " — " .. event.display, palette.green)
            close_panel()
        end
        local function moderation(title, action, minutes, color)
            return title, color, function()
                punish(title, action, minutes)
            end
        end
        panel_row("Администратор", palette.text_muted)
        local mute = panel_row("Мут")
        action_button(mute, moderation("Мут 10 мин", "mute", 10, palette.active))
        action_button(mute, moderation("Мут 1 час", "mute", 60, palette.active))
        local longer = panel_row("")
        action_button(longer, moderation("Мут 1 день", "mute", 1440, palette.active))
        action_button(longer, moderation("Снять мут", "unmute", 0, palette.green))
        local ban = panel_row("Бан")
        action_button(ban, moderation("Бан 1 день", "ban", 1440, palette.red))
        action_button(ban, moderation("Бан 7 дней", "ban", 10080, palette.red))
        local forever = panel_row("")
        action_button(forever, moderation("Бан навсегда", "ban", 0, palette.red))
        action_button(forever, moderation("Разбанить", "unban", 0, palette.green))

        row_order += 1
        local term = create("TextBox", panel_list, { BackgroundColor3 = palette.input, Size = UDim2.new(1, -8, 0, 34), LayoutOrder = row_order, Text = "", PlaceholderText = "Свой срок в минутах", PlaceholderColor3 = palette.text_muted, TextColor3 = palette.text, TextSize = 13, ClearTextOnFocus = false, ZIndex = 11 })
        round(term, 8)
        local function custom(title, action)
            return title, palette.blurple, function()
                local minutes = math.floor(tonumber(term.Text) or 0)
                if minutes < 1 then return notify(channel_id, "Впишите число минут.", palette.amber) end
                punish(title .. " на " .. minutes .. " мин", action, minutes)
            end
        end
        local own_term = panel_row("Свой срок")
        action_button(own_term, custom("Мут", "mute"))
        action_button(own_term, custom("Бан", "ban"))
        action_button(panel_row("Ещё"), moderation("Стереть всё", "purge", 0, palette.red))
    end

    action_button(panel_row(""), "Закрыть", palette.active, close_panel)
end

local function text_input(placeholder)
    row_order += 1
    local box = create("TextBox", panel_list, { BackgroundColor3 = palette.input, Size = UDim2.new(1, -8, 0, 36), LayoutOrder = row_order, Text = "", PlaceholderText = placeholder, PlaceholderColor3 = palette.text_muted, TextColor3 = palette.text, TextSize = 13, ClearTextOnFocus = false, ZIndex = 11 })
    round(box, 8)
    return box
end

local function open_group_creation()
    panel_mode = "create"
    panel.Visible = true
    local data = perform("friends")
    if not data or panel_mode ~= "create" then return end
    clear_panel()

    panel_row("Новая группа", palette.text_muted)
    local name_box = text_input("Название группы")
    local selected = {}
    panel_row("Кого пригласить (только друзья)", palette.text_muted)
    for _, user in data.friends do
        local actions = panel_row(user.display .. "  @" .. user.name)
        action_button(actions, "Выбрать", palette.active, function(button)
            selected[user.uid] = not selected[user.uid] or nil
            button.Text = selected[user.uid] and "✓ Выбран" or "Выбрать"
            button.BackgroundColor3 = selected[user.uid] and palette.green or palette.active
        end)
    end

    action_button(panel_row(""), "Создать", palette.blurple, function()
        local members = {}
        for uid in selected do
            table.insert(members, uid)
        end
        local created = perform("group", { name = name_box.Text, members = members })
        if not created then return end
        group_version += 1
        close_panel()
        local channel_id = "grp:" .. created.group.id
        groups[channel_id] = created.group
        ensure_room(channel_id, "&", created.group.name, "Участников: " .. #created.group.members, 300, 0)
        chat:SetChannel(channel_id)
    end)
end

local function member_name(uid)
    if names[uid] then return names[uid] end
    local data = call("profile", { target = uid })
    names[uid] = data and data.user and data.user.display or tostring(uid)
    return names[uid]
end

local function open_members()
    local channel_id = chat.active_channel
    local group = groups[channel_id]
    if not group then return end
    panel_mode = "members"
    panel.Visible = true
    local data = perform("friends")
    if not data or panel_mode ~= "members" then return end
    clear_panel()

    local owner = group.creator == own_uid
    local present = {}
    panel_row("Участники «" .. group.name .. "»", palette.text_muted)
    for _, uid in group.members do
        present[uid] = true
        local actions = panel_row(member_name(uid) .. (uid == group.creator and "  — создатель" or ""))
        if uid == own_uid then continue end
        action_button(actions, "Написать", palette.blurple, function()
            close_panel()
            open_direct(uid, member_name(uid))
        end)
        if owner then
            action_button(actions, "Исключить", palette.red, function()
                if not perform("group/kick", { id = group.id, uid = uid }) then return end
                table.remove(group.members, table.find(group.members, uid))
                open_members()
            end)
        end
    end

    panel_row("Пригласить друзей", palette.text_muted)
    for _, user in data.friends do
        if present[user.uid] then continue end
        local actions = panel_row(user.display .. "  @" .. user.name)
        action_button(actions, "Добавить", palette.green, function()
            local result = perform("group/invite", { id = group.id, uids = { user.uid } })
            if not result or result.added == 0 then return end
            names[user.uid] = user.display
            table.insert(group.members, user.uid)
            open_members()
        end)
    end

    if owner or is_admin then
        action_button(panel_row(""), "Удалить группу", palette.red, function()
            if not perform("group/delete", { id = group.id }) then return end
            group_version += 1
            close_panel()
            groups[channel_id] = nil
            states[channel_id] = nil
            chat:RemoveRoom(channel_id)
        end)
    end

    action_button(panel_row(""), "Выйти", palette.red, function()
        if not perform("group/leave", { id = group.id }) then return end
        group_version += 1
        close_panel()
        groups[channel_id] = nil
        states[channel_id] = nil
        chat:RemoveRoom(channel_id)
    end)
end

local function sidebar_button(title, order, handler)
    local button = create("TextButton", chat.sidebar_list, { BackgroundColor3 = palette.input, Size = UDim2.new(1, -4, 0, 30), LayoutOrder = order, FontFace = fonts.bold, Text = title, TextColor3 = palette.text_dim, TextSize = 11 })
    round(button, 6)
    button.Activated:Connect(handler)
    return button
end

people_button = sidebar_button("Друзья", 100, function()
    if panel_mode == "people" then return close_panel() end
    open_people()
end)
sidebar_button("+ Группа", 101, function()
    if panel_mode == "create" then return close_panel() end
    open_group_creation()
end)

local function open_all_groups()
    panel_mode = "all_groups"
    panel.Visible = true
    local data = perform("admin/groups", {})
    if not data or panel_mode ~= "all_groups" then return end
    clear_panel()

    panel_row("Все группы: " .. #data.list, palette.text_muted)
    for _, group in data.list do
        local people = {}
        for _, user in group.people do
            table.insert(people, user.display)
        end
        panel_row(group.name .. "  (" .. #group.members .. ")")
        panel_row(table.concat(people, ", "), palette.text_muted)
        action_button(panel_row(""), "Удалить группу", palette.red, function()
            if not perform("group/delete", { id = group.id }) then return end
            local channel_id = "grp:" .. group.id
            if groups[channel_id] then
                group_version += 1
                groups[channel_id] = nil
                states[channel_id] = nil
                chat:RemoveRoom(channel_id)
            end
            open_all_groups()
        end)
    end
end

admin_button = sidebar_button("★ Все группы", 102, function()
    if panel_mode == "all_groups" then return close_panel() end
    open_all_groups()
end)
admin_button.Visible = false

local members_button = create("TextButton", chat.header, {
    BackgroundColor3 = palette.user_bar,
    AnchorPoint = Vector2.new(1, 0.5),
    Position = UDim2.new(1, -132, 0.5, 0),
    Size = pixels(84, 22),
    FontFace = fonts.medium,
    Text = "Участники",
    TextColor3 = palette.text_dim,
    TextSize = 10,
    Visible = false,
    ZIndex = 3,
})
round(members_button, 6)
members_button.Activated:Connect(function()
    if panel_mode == "members" then return close_panel() end
    open_members()
end)

chat.on_room_changed = function(channel_id)
    close_panel()
    members_button.Visible = groups[channel_id] ~= nil
    task.spawn(refresh, channel_id, true)
end

local function activate()
    local key = key_box.Text:gsub("%s+", "")
    if key == "" then return end
    key_status.Text = "Проверяю…"
    local data = call("auth/key", nil, { key = key })
    if not data or not data.token then
        key_status.Text = data and data.error or "Сервер недоступен."
        return
    end
    store_token(data.token)
    needs_key = false
    key_screen.Visible = false
    key_box.Text = ""
    refresh(chat.active_channel, true)
end

key_button.Activated:Connect(activate)

local function search_chats(channel_id, term)
    local data = perform("searchall", nil, { q = term })
    if not data then return end
    local results = data.results or {}
    if #results == 0 then return notify(channel_id, "По запросу «" .. term .. "» ничего нет.", palette.amber) end
    notify(channel_id, "Нашлось " .. #results .. " сообщений:", palette.blurple)
    for index, item in results do
        if index > 12 then
            notify(channel_id, "…и ещё " .. (#results - 12) .. ". Уточните запрос.", palette.text_muted)
            break
        end
        notify(channel_id, item.name .. " · " .. item.label .. ": " .. item.text, palette.text)
    end
end

local function send_message(channel_id, text)
    if needs_key then return end
    if text == "/verify" then return verify() end
    if text == "/help" then
        notify(channel_id, "Команды: /find слово — поиск по чатам, /verify — подтвердить аккаунт через описание профиля Roblox.", palette.blurple)
        return
    end
    local term = text:match("^/find%s+(.+)$")
    if term then return search_chats(channel_id, term) end
    if text:sub(1, 1) == "/" then return notify(channel_id, "Неизвестная команда. Список: /help", palette.amber) end

    local body = { text = text }
    local path = text:lower():gsub("[?#].*$", "")
    local is_image_link = text:match("^https://%S+$") and (path:match("%.png$") or path:match("%.jpe?g$") or path:match("%.gif$"))
    if is_image_link then
        local upload = call("upload", { room = channel_id }, { url = text })
        if upload and upload.ok then body = { text = "", image = upload.id } end
    end

    local data = call("send", { room = channel_id }, body)
    if data and data.auth == "key" then return show_key_screen(data.error) end
    if not data or not data.ok then
        notify(channel_id, data and data.error or "Не удалось отправить сообщение.", palette.red)
        return
    end
    refresh(channel_id, false)
end

if not request_function then
    notify(chat.active_channel, "Ваш исполнитель не поддерживает HTTP-запросы.", palette.red)
    return chat
end

chat:OnSend(send_message)

task.spawn(function()
    while chat.screen.Parent do
        refresh(chat.active_channel, poll_count % 4 == 0)
        poll_count += 1
        task.wait(4)
    end
end)

return chat
