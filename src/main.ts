import * as os from 'os'
import { InstanceBase, InstanceStatus, type SomeCompanionConfigField } from '@companion-module/base'
import { GetConfigFields, type ModuleConfig } from './config.js'
import { UpdateVariableDefinitions, type VariablesSchema } from './variables.js'
import { UpgradeScripts } from './upgrades.js'
import { type GpioState, type GpioMessage } from './lwgpiocodec.js'
import { UpdateActions, type ActionsSchema } from './actions.js'
import { UpdateFeedbacks, type FeedbacksSchema } from './feedbacks.js'
import { UpdatePresets } from './presets.js'
import LwGpioClient from './lwgpioclient.js'

export type ModuleSchema = {
	config: ModuleConfig
	secrets: undefined
	actions: ActionsSchema
	feedbacks: FeedbacksSchema
	variables: VariablesSchema
}

export { UpgradeScripts }

export default class ModuleInstance extends InstanceBase<ModuleSchema> {
	config!: ModuleConfig // Setup in init()
	public localIPs: { id: string; label: string }[] = []

	public gpioState = new Map<string, GpioState>()
	public client: LwGpioClient | undefined
	private pulseTimers = new Map<string, NodeJS.Timeout>()
	updateGpioState = (change: GpioMessage): void => {
		const key = `${change.lpid}_${change.direction}_${change.pin}`
		if (this.pulseTimers.has(key)) {
			clearTimeout(this.pulseTimers.get(key))
			this.pulseTimers.delete(key)
		}
		this.gpioState.set(key, change.state)
		if (change.duration > 0) {
			const timer = setTimeout(() => {
				const originalState = change.state === 'high' ? 'low' : 'high'
				this.gpioState.set(key, originalState)
				this.pulseTimers.delete(key)
				this.checkFeedbacks('pin_state')
				this.setVariableValues({ [`state_${key}`]: originalState })
			}, change.duration)
			this.pulseTimers.set(key, timer)
		}
		this.checkFeedbacks('pin_state')
		this.setVariableValues({ [`state_${key}`]: change.state })
	}
	constructor(internal: unknown) {
		super(internal)

		// Get local IPs for Config
		const interfaces = os.networkInterfaces()
		const interface_names = Object.keys(interfaces)
		this.updateGpioState = this.updateGpioState.bind(this)

		interface_names.forEach((nic) => {
			const ips = interfaces[nic]
			if (ips) {
				ips.forEach((ip) => {
					if (ip.family == 'IPv4') {
						this.localIPs.push({ id: ip.address, label: `${nic}: ${ip.address}` })
					}
				})
			}
		})
	}

	async init(config: ModuleConfig): Promise<void> {
		this.config = config
		this.updateStatus(InstanceStatus.Connecting, 'Initializing Multicast GPIO connection...')
		this.init_gpio()
		this.updateActions() // export actions
		this.updateFeedbacks() // export feedbacks
		this.updatePresets() // export Presets
		this.updateVariableDefinitions() // export variable definitions
	}
	// When module gets deleted
	async destroy(): Promise<void> {
		this.log('debug', 'destroy')
	}

	async configUpdated(config: ModuleConfig): Promise<void> {
		this.client?.close()
		this.config = config
		this.init_gpio()
		this.updateActions()
	}

	private init_gpio(): void {
		this.updateStatus(InstanceStatus.Connecting, 'Initializing Multicast GPIO...')
		this.client = new LwGpioClient(this.config.local_ip, this.config.devtype, this.updateGpioState)
		this.updateStatus(InstanceStatus.Ok)
	}
	// Return config fields for web config
	getConfigFields(): SomeCompanionConfigField[] {
		return GetConfigFields()
	}

	updateActions(): void {
		UpdateActions(this)
	}

	updateFeedbacks(): void {
		UpdateFeedbacks(this)
	}

	updatePresets(): void {
		UpdatePresets(this)
	}

	updateVariableDefinitions(): void {
		UpdateVariableDefinitions(this)
	}
}
