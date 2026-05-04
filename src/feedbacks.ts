import type ModuleInstance from './main.js'

export type FeedbacksSchema = {
	pin_state: {
		type: 'boolean'
		options: {
			lpid: number
			pin: number
		}
	}
}
export function UpdateFeedbacks(self: ModuleInstance): void {
	self.setFeedbackDefinitions({
		pin_state: {
			type: 'boolean',
			name: 'GPIO Pin State',
			description: 'Change button style based on a specific Livewire GPIO Pin',
			defaultStyle: {
				bgcolor: 0xffffff,
				color: 0x000000,
			},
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
					min: 1,
					max: 5,
				},
			],
			callback: (feedback) => {
				const direction = self.config.devtype === 'console' ? 'gpi' : 'gpo'
				const key = `${feedback.options.lpid}_${direction}_${feedback.options.pin}`
				if (self.config.devtype === 'node' && !self.gpioState.has(key)) {
					self.gpioState.set(key, 'high')
					self.client?.readState(feedback.options.lpid, feedback.options.pin)
				}
				const currentState = self.gpioState.get(key)
				return currentState === 'low'
			},
		},
	})
}
