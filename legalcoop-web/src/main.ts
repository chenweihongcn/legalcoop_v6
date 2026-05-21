import { createApp } from 'vue'
import { createPinia } from 'pinia'
import axios from 'axios'
import App from './App.vue'
import router from './router'
import { getApiBaseUrl, rewriteApiRequestUrl } from './api/runtime'
import './style.css'

document.documentElement.classList.add('theme-ops-density')
document.body.classList.add('theme-ops-density')

function rewriteApiRequestInput(input: RequestInfo | URL): RequestInfo | URL {
	if (typeof input === 'string') {
		return rewriteApiRequestUrl(input)
	}
	if (input instanceof URL) {
		const nextUrl = rewriteApiRequestUrl(input.toString())
		return nextUrl === input.toString() ? input : new URL(nextUrl)
	}
	if (input instanceof Request) {
		const nextUrl = rewriteApiRequestUrl(input.url)
		return nextUrl === input.url ? input : new Request(nextUrl, input)
	}
	return input
}

const apiBaseUrl = getApiBaseUrl()
if (apiBaseUrl) {
	axios.defaults.baseURL = apiBaseUrl
	const nativeFetch = window.fetch.bind(window)
	window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
		return nativeFetch(rewriteApiRequestInput(input), init)
	}) as typeof window.fetch
}

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')
