import * as dgram from 'node:dgram'
import { LwGpioCodec, type GpioDeviceType, type GpioMessage } from './lwgpiocodec.js'
import type ModuleInstance from './main.js'
import { networkInterfaces } from 'os'
import type { Socket } from 'node:dgram'
import { InstanceStatus } from '@companion-module/base'

/**
 * Multicast client - adapted from sACN library by Asher Robinson for Disco Pixel Productions
 * GitHub @asherrobinson
 */
export type GpioCallback = (data: GpioMessage) => void

const MCAST_GPIO_ADDR = '239.192.255.4'

export default class LwGpioClient {
	#config: {
		listenerPortNumber: number
		clientMode: GpioDeviceType
		localInterfaceIP: string
		callback: GpioCallback | undefined
	} = {
		listenerPortNumber: 2055,
		clientMode: 'node',
		localInterfaceIP: '',
		callback: undefined,
	}
	#listener: Socket | undefined
	#sender: Socket | undefined
	#state: boolean = false
	constructor(
		localInterfaceIP: string,
		mode: GpioDeviceType,
		instance: ModuleInstance,
		callback: GpioCallback,
		options?: object,
	) {
		options = options || {}
		this.#config = {
			...this.#config,
			...{ localInterfaceIP: localInterfaceIP },
			...{ clientMode: mode },
			...{ listenerPortNumber: mode === 'console' ? 2055 : 2060 },
			...{ callback: callback },
			...options,
		}
		if (this.#preStart()) {
			this.#listener = this.#startLwGpioServer()
			this.#sender = this.#startLwGpioClient()
			this.subscribeMulticast()
			instance.updateStatus(InstanceStatus.Ok)
		} else {
			instance.updateStatus(InstanceStatus.ConnectionFailure)
		}
	}
	#preStart = () => {
		const localIPs = getLocalInterfaceIPs()
		if (!localIPs.find((i: string) => i === this.#config.localInterfaceIP)) {
			console.log(`No interface with address ${this.#config.localInterfaceIP}`)
			return false
		}
		return true
	}
	#startLwGpioClient = () => {
		const sender = dgram.createSocket({ type: 'udp4', reuseAddr: false })
		sender.on('error', (err) => {
			console.error('Multicast GPIO sender error', err)
			sender.close()
			this.#state = false
		})
		sender.on('message', (buffer: Buffer, rinfo: dgram.RemoteInfo) => {
			console.log(
				`${buffer.length} bytes received from ${rinfo.address}:${rinfo.port} on port ${sender.address().port}`,
			)
			const msgs = LwGpioCodec.decode(buffer)
			for (const msg of msgs) {
				console.log(msg)
				this.#multicastGpioMessageHandler(msg)
			}
		})
		sender.on('listening', () => {
			const address = sender.address()
			console.log(`Multicast GPIO sender bound to ${address.address}:${address.port}`)
		})
		sender.bind(0, this.#config.localInterfaceIP)
		return sender
	}
	#startLwGpioServer = () => {
		const listener = dgram.createSocket({ type: 'udp4', reuseAddr: true })

		listener.on('error', (err) => {
			console.error('Multicast GPIO listener error', err)
			listener.close()
			this.#state = false
		})

		listener.on('message', (buffer: Buffer, rinfo: dgram.RemoteInfo) => {
			console.log(
				`${buffer.length} bytes received from ${rinfo.address}:${rinfo.port} on port ${listener.address().port}`,
			)
			const msgs = LwGpioCodec.decode(buffer)
			for (const msg of msgs) {
				console.log(msg)
				this.#multicastGpioMessageHandler(msg)
			}
		})
		listener.on('listening', () => {
			this.#state = true
			const address = listener.address()
			console.log(`Multicast GPIO listener listening on ${address.address}:${address.port}`)
			this.#listener?.setMulticastTTL(1)
			this.subscribeMulticast()
		})
		listener.bind(this.#config.listenerPortNumber, '0.0.0.0')
		return listener
	}
	subscribeMulticast = (): void => {
		if (this.#state) {
			console.log(`Multicast GPIO listener subscribing to ${MCAST_GPIO_ADDR} from ${this.#config.localInterfaceIP}`)
			this.#listener?.addMembership(MCAST_GPIO_ADDR, this.#config.localInterfaceIP)
		}
	}
	close = (): void => {
		if (this.#state) {
			console.log('Unsubscribing and shutting down...')
			this.#listener?.dropMembership(MCAST_GPIO_ADDR, this.#config.localInterfaceIP)
			this.#listener?.close()
			this.#sender?.close()
		}
		this.#state = false
	}
	resubscribeMulticast = (): void => {
		if (this.#state) {
			this.#listener?.dropMembership(MCAST_GPIO_ADDR, this.#config.localInterfaceIP)
			this.#listener?.addMembership(MCAST_GPIO_ADDR, this.#config.localInterfaceIP)
		}
	}
	#multicastGpioMessageHandler = (message: GpioMessage) => {
		if (this.#config.callback !== undefined) this.#config.callback(message)
	}
	public send(msg: GpioMessage, op?: string): void {
		const opcode = op ? op : this.#config.clientMode === 'console' ? 'WRNI' : 'INDI'
		const buffer = LwGpioCodec.encode(msg, this.#config.clientMode, opcode)
		const port = this.#config.clientMode === 'console' ? 2060 : 2055
		console.log(`Sending GPIO message to ${MCAST_GPIO_ADDR}:${port}`, msg)
		this.#sender?.send(buffer, port, MCAST_GPIO_ADDR, this.sendcallback)
	}
	public readState(lpid: number, pin: number): void {
		if (lpid > 32767 || pin > 5) {
			throw Error('LPID > 32767 and Pin > 5 not allowed.')
		}
		const msg: GpioMessage = {
			direction: 'gpo',
			lpid: lpid,
			pin: pin,
			state: 'high',
			duration: 0,
		}
		this.send(msg, 'READ')
	}
	private sendcallback(this: void, error: Error | null, bytes: number): void {
		if (error) {
			console.log('Error sending GPIO message', error)
		} else {
			console.log(`${bytes} bytes sent`)
		}
	}
}

export function getLocalInterfaceIPs(): string[] {
	// @ts-expect-error idk
	return Object.values(networkInterfaces()).reduce((r, list) => r.concat(list.reduce((rr, i) => rr.concat(i.family === "IPv4" && !i.internal && i.address || []), [])), []);
}
