import { expect, test } from "bun:test"
import type { Context } from "@opencode/plugin/tui/context"
import { ScrollBoxRenderable, TextRenderable } from "@opentui/core"
import { createTestRenderer } from "@opentui/core/testing"
import sweep from "../src/tui.ts"

type Command = { slash: { name: string }; run(): void }

async function fixture(options: Context["options"] = {}, width = 80) {
	const screen = await createTestRenderer({ width, height: 20 })
	const { renderer } = screen
	const scroll = new ScrollBoxRenderable(renderer, {
		stickyStart: "bottom",
		flexGrow: 1,
	})
	renderer.root.add(scroll)
	const messages: { type: string; id: string; [key: string]: unknown }[] = []
	const route = { type: "session", sessionID: "one" }
	const commands = new Map<string, () => void>()
	const cleanup = sweep.setup({
		renderer,
		options,
		theme: {
			background: { raised: { base: "#222222" } },
			text: {
				base: "#ffffff",
				muted: "#aaaaaa",
				feedback: { info: { base: "#abcdef" } },
			},
			decrease: () => "#333333",
		},
		ui: {
			router: { current: () => route },
			slot: ({ render }: { render(): void }) => {
				render()
				return () => commands.clear()
			},
			toast: { show() {} },
		},
		keymap: {
			layer: (register: () => { commands: Command[] }) => {
				for (const command of register().commands)
					commands.set(command.slash.name, command.run)
			},
		},
		data: { session: { get: () => ({}), message: { list: () => messages } } },
	} as unknown as Context)
	return {
		...screen,
		route,
		scroll,
		add(id: string, content: string) {
			messages.push({ id, type: "user" })
			scroll.add(new TextRenderable(renderer, { id, content }))
		},
		reply(id: string) {
			messages.push({
				id,
				type: "assistant",
				agent: "build",
				content: [{ type: "tool" }, { type: "tool" }],
				time: { created: 1000, completed: 66000 },
				cost: 0.42,
			})
			scroll.add(new TextRenderable(renderer, { id, content: "reply" }))
		},
		async frame(command?: string) {
			if (command) commands.get(command)!()
			await screen.renderOnce()
			return screen.captureCharFrame()
		},
		async [Symbol.asyncDispose]() {
			cleanup()
			await screen.dispose()
		},
	}
}

test.each([
	[{}, "1 prompt · 1 agent · 2 tools · 1m 5s · $0.42"],
	[{ showPrompts: false }, "1 agent · 2 tools · 1m 5s · $0.42"],
	[{ showAgents: false }, "1 prompt · 2 tools · 1m 5s · $0.42"],
	[{ showTools: false }, "1 prompt · 1 agent · 1m 5s · $0.42"],
	[{ showTime: false }, "1 prompt · 1 agent · 2 tools · $0.42"],
	[{ showCost: false }, "1 prompt · 1 agent · 2 tools · 1m 5s"],
	[
		{ showPrompts: false, showAgents: false, showTime: false, showCost: false },
		"2 tools",
	],
] as const)("card details with %j", async (options, expected) => {
	await using ui = await fixture(options)
	ui.add("msg_1", "prompt")
	ui.reply("msg_2")
	const frame = await ui.frame("sweep")
	expect(frame).toContain("2 previous messages")
	expect(frame.split("\n")[2]?.trimEnd()).toBe(`┃     ${expected}`)
})

test("disabling all details leaves only the title and padding", async () => {
	await using ui = await fixture({
		showPrompts: false,
		showAgents: false,
		showTools: false,
		showTime: false,
		showCost: false,
	})
	ui.add("msg_1", "prompt")
	ui.reply("msg_2")
	expect(await ui.frame("sweep")).toContain("2 previous messages")
	expect(ui.scroll.y).toBe(3) // title and one row of padding on each side
	expect(await ui.frame("unsweep")).toContain("reply")
})

test("the detail row disappears when the enabled stats have no usage", async () => {
	await using ui = await fixture({ showPrompts: false })
	ui.add("msg_1", "prompt")
	expect(await ui.frame("sweep")).toContain("1 previous message")
	expect(ui.scroll.y).toBe(3)
})

test("wrapped details have separators only between stats on the same line", async () => {
	await using ui = await fixture({ showPrompts: false }, 32)
	ui.add("msg_1", "prompt")
	ui.reply("msg_2")
	const lines = (await ui.frame("sweep")).split("\n")
	expect(lines[2]?.trimEnd()).toBe("┃     1 agent · 2 tools · 1m 5s")
	expect(lines[3]?.trimEnd()).toBe("┃     $0.42")
})

test("new messages stay visible, then roll into one card; sweep again restores both", async () => {
	await using ui = await fixture()
	ui.add("msg_1", "first prompt")
	expect(await ui.frame("sweep")).not.toContain("first prompt")
	ui.add("msg_2", "second prompt")
	expect(await ui.frame()).toContain("second prompt")
	const folded = await ui.frame("sweep")
	expect(folded.match(/previous message/g)).toHaveLength(1)
	expect(folded).toContain("2 previous messages")
	expect(folded).not.toContain("second prompt")
	const restored = await ui.frame("sweep")
	expect(restored).toContain("first prompt")
	expect(restored).toContain("second prompt")
})

test("mouse, unsweep and session changes release the fold", async () => {
	await using ui = await fixture()
	ui.add("msg_1", "original prompt")
	await ui.frame("sweep")
	await ui.mockMouse.click(5, 1)
	expect(await ui.frame()).toContain("original prompt")
	await ui.frame("sweep")
	expect(await ui.frame("unsweep")).toContain("original prompt")
	await ui.frame("sweep")
	ui.route.sessionID = "two"
	expect(await ui.frame()).toContain("original prompt")
})

test("empty views and unrelated scrollboxes are left alone", async () => {
	await using ui = await fixture()
	expect(await ui.frame("sweep")).not.toContain("expand")
	ui.add("not-a-message", "unrelated")
	expect(await ui.frame("sweep")).toContain("unrelated")
})
