import { createApp, h } from 'vue'
import { RouterView, createRouter, createWebHashHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import '@/style.css'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { useHealthStore } from '@/modules/health/stores/health'
import HealthDashboardPage from '@/modules/health/pages/HealthDashboardPage.vue'
import HealthVaccinationsPage from '@/modules/health/pages/HealthVaccinationsPage.vue'
import HealthMedicationsPage from '@/modules/health/pages/HealthMedicationsPage.vue'
import HealthMeasurementsPage from '@/modules/health/pages/HealthMeasurementsPage.vue'
import HealthVisitsPage from '@/modules/health/pages/HealthVisitsPage.vue'
import { addDays, getTodayIso } from '@/utils/date'

const FAMILY_ID = '11111111-1111-1111-1111-111111111111'
const MEMBER_ID = '22222222-2222-2222-2222-222222222222'
const today = getTodayIso()

const pinia = createPinia()
setActivePinia(pinia)

const household = useHouseholdStore()
household.family = {
  id: FAMILY_ID,
  ownerUserId: 'user-1',
  name: 'Keluarga Uji',
  timezone: 'Asia/Jakarta',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z'
}
household.members = [
  {
    id: MEMBER_ID,
    familyId: FAMILY_ID,
    displayName: 'Istri',
    relationship: 'istri',
    birthDate: '1990-05-10',
    avatarPath: null,
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  }
]
household.loaded = true

const health = useHealthStore()
health.selectedMemberId = MEMBER_ID
health.profile = {
  id: 'profile-1',
  familyId: FAMILY_ID,
  memberId: MEMBER_ID,
  bloodType: 'O',
  allergies: 'udang, debu',
  conditions: null,
  notes: 'Obat rutin: vitamin D',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z'
}
health.vaccinations = [
  {
    id: 'v1',
    familyId: FAMILY_ID,
    memberId: MEMBER_ID,
    vaccineName: 'Influenza',
    doseLabel: 'Dosis 1',
    administeredOn: addDays(today, -40),
    nextDueOn: addDays(today, -2),
    place: 'Klinik Sehat',
    notes: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  },
  {
    id: 'v2',
    familyId: FAMILY_ID,
    memberId: MEMBER_ID,
    vaccineName: 'HPV',
    doseLabel: 'Dosis 2',
    administeredOn: addDays(today, -30),
    nextDueOn: addDays(today, 20),
    place: 'Puskesmas',
    notes: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  },
  {
    id: 'v3',
    familyId: FAMILY_ID,
    memberId: MEMBER_ID,
    vaccineName: 'Campak',
    doseLabel: null,
    administeredOn: addDays(today, -100),
    nextDueOn: null,
    place: null,
    notes: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  }
]
health.medications = [
  {
    id: 'm1',
    familyId: FAMILY_ID,
    memberId: MEMBER_ID,
    name: 'Paracetamol',
    dose: '500 mg',
    frequency: '2x sehari',
    purpose: 'demam',
    startedOn: addDays(today, -3),
    endedOn: null,
    isActive: true,
    notes: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  },
  {
    id: 'm2',
    familyId: FAMILY_ID,
    memberId: MEMBER_ID,
    name: 'Amoxicillin',
    dose: '250 mg',
    frequency: '3x sehari',
    purpose: 'radang tenggorokan',
    startedOn: addDays(today, -15),
    endedOn: addDays(today, -10),
    isActive: true,
    notes: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  }
]
health.measurements = [
  {
    id: 'p1',
    familyId: FAMILY_ID,
    memberId: MEMBER_ID,
    measuredOn: addDays(today, -1),
    weightKg: 60.5,
    heightCm: 165,
    systolic: 120,
    diastolic: 80,
    temperatureC: 36.5,
    notes: 'Diukur pagi',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  },
  {
    id: 'p2',
    familyId: FAMILY_ID,
    memberId: MEMBER_ID,
    measuredOn: addDays(today, -30),
    weightKg: 61.5,
    heightCm: 165,
    systolic: null,
    diastolic: null,
    temperatureC: null,
    notes: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  }
]
health.visits = [
  {
    id: 'x1',
    familyId: FAMILY_ID,
    memberId: MEMBER_ID,
    visitedOn: addDays(today, -5),
    place: 'Puskesmas',
    doctorName: 'dr. Sari',
    reason: 'demam tiga hari',
    diagnosis: 'infeksi virus',
    followUpOn: addDays(today, 5),
    notes: 'Obat diminum sampai habis',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  }
]
health.loaded = true

const router = createRouter({
  history: createWebHashHistory('/'),
  routes: [
    { path: '/', redirect: '/health' },
    { path: '/health', name: 'health', component: HealthDashboardPage },
    { path: '/health/vaccinations', name: 'health-vaccinations', component: HealthVaccinationsPage },
    { path: '/health/medications', name: 'health-medications', component: HealthMedicationsPage },
    { path: '/health/measurements', name: 'health-measurements', component: HealthMeasurementsPage },
    { path: '/health/visits', name: 'health-visits', component: HealthVisitsPage }
  ]
})

const App = {
  setup() {
    return () =>
      h('div', { class: 'app-shell' }, [
        h('main', { id: 'main-content', class: 'app-container', tabindex: -1 }, [h(RouterView)])
      ])
  }
}

const app = createApp(App)
app.config.errorHandler = (err) => {
  const target = document.querySelector('#main-content')
  if (target) target.textContent = `RENDER ERROR: ${String(err)}`
  console.error(err)
}
app.use(pinia).use(router).mount('#app')
