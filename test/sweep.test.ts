import { expect, test } from "bun:test"
import type { Context } from "@opencode/plugin/tui/context"
import { ScrollBoxRenderable, TextRenderable } from "@opentui/core"
import { createTestRenderer } from "@opentui/core/testing"
import sweep from "../src/tui.ts"

type Command = { slash: { name: string }; run(): void }

async function fixture() {
	const screen = await createTestRenderer({ width: 80, height: 20 })
	const { renderer } = screen
	const scroll = new ScrollBoxRenderable(renderer, {
		stickyStart: "bottom",
		flexGrow: 1,
	})
	renderer.root.add(scroll)
	const messages: { type: string; id: string }[] = []
	const route = { type: "session", sessionID: "one" }
	const commands = new Map<string, () => void>()
	const cleanup = sweep.setup({
		renderer,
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
