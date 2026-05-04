import type ModuleInstance from './main.js'
import type { GpioMessage, GpioState } from './lwgpiocodec.js'

export type ActionsSchema = {
	write_gpio: {
		options: {
			lpid: number
			pin: number
			state: GpioState
			duration: number
		}
	}
}
export function UpdateActions(self: ModuleInstance): void {
	const allow_pulse = self.config.devtype === 'console' ? 'true' : 'false'
	self.setActionDefinitions({
		write_gpio: {
			name: 'Send GPIO',
			options: [
				{
					type: 'number',
					label: 'Livewire Channel Number',
					id: 'lpid',
					default: 1,
					min: 1,
					max: 32767,
				},
				{
					type: 'number',
					label: 'Pin',
					id: 'pin',
					default: 1,
					max: 5,
					min: 1,
				},
				{
					type: 'dropdown',
					label: 'State',
					id: 'state',
					default: 'low',
					choices: [
						{ id: 'high', label: 'High' },
						{ id: 'low', label: 'Low' },
					],
				},
				{
					type: 'number',
					label: 'Duration',
					description: 'Pulse duration in mS. 0 for latched.',
					isVisibleExpression: allow_pulse,
					id: 'duration',
					min: 0,
					max: 7750,
					default: 0,
				},
			],
			callback: async (action) => {
				const msg: GpioMessage = {
					lpid: Number(action.options.lpid),
					pin: Number(action.options.pin),
					duration: Number(action.options.duration),
					direction: self.config.devtype === 'node' ? 'gpi' : 'gpo',
					state: action.options.state,
				}
				self.client?.send(msg)
			},
		},
	})
}
