## Livewire Multicast GPIO Module

This module will bind to the interface you select either as a node (the intended usage) or as a console.

When connected as a node, the messages sent emulate changing pin states on an Axia GPIO node, and those states can be read by all consoles on the network. Pin states written by consoles for the selected Livewire channel number are available as feedbacks.

When connected as a console, the messages sent emulate the writing of pin states by a console, and those changes will be reflected on any GPIO port whose source field is set to the specified Livewire Channel Number. Pin states on the input of that port are available as feedbacks.

### Examples

![Microphone ON button](images/on_button_setup.png 'Example microphone ON button')
