import { requestOpen } from './services/workspaces.js'
import { createRouter, createWebHashHistory } from 'vue-router'

const routes = [
	{ path: '/', redirect: '/read' },
	{ path: '/read/:module?/:book?/:chapter?', name: 'read', component: () => import('./views/ReadingView.vue') },
	// the Bible and the library are part of the reading view (its tabs, its left panel)
	{ path: '/bible/:module?/:book?/:chapter?', name: 'bible', redirect: to => ({ name: 'read', params: to.params, query: to.query }) },
	{ path: '/library', name: 'library', redirect: { name: 'read', query: { lib: '1' } } },
	{ path: '/commentary/:module?/:book?/:chapter?', name: 'commentary', component: () => import('./views/BibleView.vue') },
	{ path: '/dict/:module?/:key(.*)?', name: 'dict', component: () => import('./views/DictView.vue') },
	{ path: '/book/:module?', name: 'book', component: () => import('./views/BookView.vue') },
	{ path: '/search', name: 'search', component: () => import('./views/SearchView.vue') },
	{ path: '/bookmarks', name: 'bookmarks', component: () => import('./views/BookmarksView.vue') },
	{ path: '/notes', name: 'notes', component: () => import('./views/BookmarksView.vue'), props: { notesOnly: true } },
	{ path: '/pads/:label?', name: 'pads', component: () => import('./views/StudyPadsView.vue') },
	{ path: '/plan/:module?', name: 'plan', component: () => import('./views/PlanView.vue') },
	{ path: '/planner', name: 'planner', component: () => import('./views/PlannerView.vue') },
	{ path: '/sermons/:id?', name: 'sermons', component: () => import('./views/SermonsView.vue') },
	{ path: '/facts/:key?', name: 'facts', component: () => import('./views/FactsView.vue') },
	{ path: '/synopsis/:id?', name: 'synopsis', component: () => import('./views/SynopsisView.vue') },
	{ path: '/wordstudy/:strong?', name: 'wordstudy', component: () => import('./views/WordStudyView.vue') },
	{ path: '/syntax/:osis?', name: 'syntax', component: () => import('./views/SyntaxView.vue') },
	{ path: '/interlinear/:book?/:chapter?', name: 'interlinear', component: () => import('./views/InterlinearView.vue') },
	{ path: '/projects/:id?', name: 'projects', component: () => import('./views/ProjectsView.vue') },
	{ path: '/exegesis/:id', name: 'exegesis', component: () => import('./views/ExegesisView.vue') },
	{ path: '/decks/:id?', name: 'decks', component: () => import('./views/DecksView.vue') },
	{ path: '/presenter/:id', name: 'presenter', component: () => import('./views/PresenterView.vue'), meta: { bare: true } },
	{ path: '/remote', name: 'remote', component: () => import('./views/RemoteView.vue') },
	{ path: '/ebooks/:ref?', name: 'ebooks', component: () => import('./views/EbooksView.vue') },
	{ path: '/shared', name: 'shared', component: () => import('./views/SharedView.vue') },
	{ path: '/conflicts', name: 'conflicts', component: () => import('./views/ConflictsView.vue') },
	{ path: '/devices', name: 'devices', component: () => import('./views/DevicesView.vue') },
]

const router = createRouter({ history: createWebHashHistory(), routes })

/**
 * A commentary, book, lexicon or e-book asked for from anywhere (a search hit, a link in
 * a note, the side panel) opens in the active workspace tab, like a library click --
 * the desktop has no separate pages for them either. `?standalone=1` keeps the old page.
 */
const INTO_TABS = new Set(['commentary', 'book', 'dict'])
router.beforeEach((to, from) => {
	const wanted = INTO_TABS.has(to.name) || (to.name === 'ebooks' && to.params.ref)
	if (!wanted || to.query.standalone) {
		return true
	}
	requestOpen({ name: to.name, params: { ...to.params }, query: { ...to.query } })
	return from.name === 'read' ? false : { name: 'read' }
})

export default router
