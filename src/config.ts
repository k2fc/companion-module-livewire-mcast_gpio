import type { DropdownChoice, SomeCompanionConfigField } from '@companion-module/base'
import type { GpioDeviceType } from './lwgpiocodec.js'
import { getLocalInterfaceIPs } from './lwgpioclient.js'

export type ModuleConfig = {
	local_ip: string
	devtype: GpioDeviceType
}

export function GetConfigFields(): SomeCompanionConfigField[] {
	const localIpChoices: DropdownChoice[] = []
	getLocalInterfaceIPs().forEach((elem) => localIpChoices.push({ id: elem, label: elem }))
	return [
		{
			type: 'dropdown',
			id: 'devtype',
			label: 'GPIO Device Type',
			default: 'node',
			width: 6,
			choices: [
				{ id: 'node', label: 'Node' },
				{ id: 'console', label: 'Console' },
			],
		},
		{
			type: 'dropdown',
			id: 'local_ip',
			label: 'Local IP in Livewire Network',
			default: 'Choose a local IP address... ',
			width: 6,
			choices: localIpChoices,
		},
	]
}
