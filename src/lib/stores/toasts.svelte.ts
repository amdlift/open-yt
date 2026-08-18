type Toast = { id: number; message: string };

let nextId = 1;

class Toasts {
	items = $state<Toast[]>([]);

	push(message: string, durationMs = 4000) {
		const id = nextId++;
		this.items = [...this.items, { id, message }];
		setTimeout(() => this.dismiss(id), durationMs);
	}

	dismiss(id: number) {
		this.items = this.items.filter((toast) => toast.id !== id);
	}
}

export const toasts = new Toasts();
