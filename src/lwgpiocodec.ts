export type GpioDirection = 'gpi' | 'gpo'
export type GpioState = 'high' | 'low'
export type GpioDeviceType = 'node' | 'console'

export interface GpioMessage {
	lpid: number
	pin: number
	duration: number // 0 for latched, ms for pulse
	direction: GpioDirection
	state: GpioState
}

export class LwGpioCodec {
	static #sequence = Math.floor(Math.random() * 0x10000)
	static encode(msg: GpioMessage, devtype: GpioDeviceType, command: string): Buffer {
		const itemBuffers: Buffer[] = []

		if (msg.lpid < 0 || msg.lpid > 32767) throw new Error('Invalid LPID')

		const item = Buffer.alloc(6)
		item.writeUInt8(0, 0)
		item.writeUInt16BE(msg.lpid, 1)

		const circuitByte = msg.direction === 'gpo' ? 9 - msg.pin : 14 - msg.pin
		item.writeUInt8(circuitByte, 3)
		item.writeUInt8(7, 4)
		item.writeUInt8(this.encodeState(msg.state, devtype, msg.duration), 5)

		itemBuffers.push(item)

		const header = Buffer.alloc(22)
		header.writeUInt32BE(0x03000207, 0)
		header.writeUInt32BE(this.#sequence, 4)
		header.write(command.padEnd(4).substring(0, 4), 16, 'ascii')
		header.writeUInt16BE(1, 20)

		this.#sequence += 1
		return Buffer.concat([header, ...itemBuffers])
	}

	static decode(buffer: Buffer): GpioMessage[] {
		if (buffer.length < 22) {
			console.log(`Buffer length of ${buffer.length} is less than the minimum of 22.`, buffer)
			return []
		}
		if (buffer.readUInt32BE(0) !== 0x03000207) {
			console.log(`Buffer did not start with the required magic number.`, buffer)
			return []
		}

		const count = buffer.readUInt8(21)
		const results: GpioMessage[] = []

		let pos = 22
		let lastLpid = 0

		for (let i = 0; i < count; i++) {
			if (pos + 6 > buffer.length) break

			let lpid = buffer.readUInt16BE(pos + 1)
			if (lpid === 65535) lpid = lastLpid
			lastLpid = lpid

			const lcid = buffer.readUInt8(pos + 3) & 0x0f
			if (lcid !== 0x0f) {
				const direction: GpioDirection = lcid >= 9 ? 'gpi' : 'gpo'
				const pin = direction === 'gpi' ? 14 - lcid : 9 - lcid

				const stateByte = buffer.readUInt8(pos + 5)
				const { state, duration } = this.decodeState(stateByte)

				results.push({ lpid, pin, duration, direction, state })
			}

			pos += buffer.readUInt8(pos + 4) === 0x09 ? 7 : 6
		}

		return results
	}

	private static encodeState(state: GpioState, devtype: GpioDeviceType, ms: number): number {
		if (devtype === 'node') {
			return state === 'low' ? 1 : 0
		}
		if (ms === 0) return state === 'high' ? 128 : 192
		if (ms > 7750) throw new Error(`Duration ${ms}ms is too long for the GPIO protocol (max 7750ms).`)

		// Use 10ms resolution for pulses up to 630ms
		if (ms <= 630) {
			const steps = Math.round(ms / 10)
			const clamped = Math.max(1, Math.min(63, steps))
			return state === 'high' ? 128 + clamped : 192 + clamped
		}

		// Use 250ms resolution for longer pulses
		const steps = Math.round(ms / 250)
		const clamped = Math.max(1, Math.min(31, steps))
		return state === 'high' ? clamped : 64 + clamped
	}

	private static decodeState(s: number): { state: GpioState; duration: number } {
		if (s > 192) return { state: 'low', duration: (s - 192) * 10 }
		if (s === 192) return { state: 'low', duration: 0 }
		if (s > 128) return { state: 'high', duration: (s - 128) * 10 }
		if (s === 128) return { state: 'high', duration: 0 }
		if (s > 64) return { state: 'low', duration: (s - 64) * 250 }
		if (s === 64) return { state: 'low', duration: 0 }
		if (s > 1) return { state: 'high', duration: s * 250 }
		return { state: s === 1 ? 'low' : 'high', duration: 0 }
	}
}
