const routes = [
  {
    path: '/',
    component: () => import('@/layouts/StudioLayout.vue'),
    children: [
      { path: '', component: () => import('@/pages/StudioPage.vue') }
    ]
  },
  // опростен режим за телефон
  { path: '/quick', component: () => import('@/pages/QuickPage.vue') },

  // Always leave this as last one
  {
    path: '/:catchAll(.*)*',
    component: () => import('@/pages/ErrorNotFound.vue')
  }
]

export default routes
