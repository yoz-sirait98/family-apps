import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import VaccinationForm from '../components/VaccinationForm.vue'
import MeasurementForm from '../components/MeasurementForm.vue'
import MedicationForm from '../components/MedicationForm.vue'
import { getTodayIso } from '@/utils/date'

describe('VaccinationForm', () => {
  it('menampilkan validasi saat nama kosong lalu mengirim payload saat terisi', async () => {
    const wrapper = mount(VaccinationForm, { props: { saving: false } })

    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.text()).toContain('Nama vaksin wajib diisi.')

    const nameInput = wrapper.find('input[placeholder*="Campak"]')
    await nameInput.setValue('Campak')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.text()).toContain('Isi minimal tanggal pemberian atau tanggal jadwal berikutnya.')

    const dateInputs = wrapper.findAll('input[type="date"]')
    await dateInputs[0]!.setValue('2026-11-01')
    await dateInputs[1]!.setValue('2027-11-01')
    await wrapper.find('input[placeholder*="Puskesmas"]').setValue('Puskesmas')
    await wrapper.find('form').trigger('submit')

    const payload = wrapper.emitted('submit')?.[0]?.[0]
    expect(payload).toMatchObject({
      vaccineName: 'Campak',
      administeredOn: '2026-11-01',
      nextDueOn: '2027-11-01',
      place: 'Puskesmas'
    })
  })

  it('memuat nilai awal saat mengubah catatan', () => {
    const wrapper = mount(VaccinationForm, {
      props: {
        saving: false,
        initial: {
          id: 'vacc-1',
          familyId: 'fam-1',
          memberId: 'member-1',
          vaccineName: 'Influenza',
          doseLabel: 'Booster',
          administeredOn: '2026-01-10',
          nextDueOn: null,
          place: 'Klinik',
          notes: 'reaksi ringan',
          createdAt: '2026-01-10T00:00:00Z',
          updatedAt: '2026-01-10T00:00:00Z'
        }
      }
    })

    const values = wrapper.findAll('input').map((input) => (input.element as HTMLInputElement).value)
    expect(values).toContain('Influenza')
    expect(values).toContain('Booster')
    expect(values).toContain('2026-01-10')
    expect(wrapper.text()).toContain('Ubah catatan imunisasi')
  })
})

describe('MeasurementForm', () => {
  it('menolak form kosong dan angka bukan bilangan', async () => {
    const wrapper = mount(MeasurementForm, { props: { saving: false } })

    await wrapper.find('form').trigger('submit')
    expect(wrapper.text()).toContain('Isi minimal satu angka pengukuran.')

    await wrapper.find('input[placeholder="Mis. 60,5"]').setValue('abc')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.text()).toContain('Berat badan harus berupa angka.')
  })

  it('mengubah koma desimal menjadi angka dan mengirim payload', async () => {
    const wrapper = mount(MeasurementForm, { props: { saving: false } })

    await wrapper.find('input[placeholder="Mis. 60,5"]').setValue('60,5')
    await wrapper.find('input[placeholder="Mis. 165"]').setValue('165')
    await wrapper.find('input[placeholder="Mis. 120"]').setValue('120')
    await wrapper.find('input[placeholder="Mis. 80"]').setValue('80')
    await wrapper.find('input[placeholder="Mis. 36,5"]').setValue('36,5')
    await wrapper.find('form').trigger('submit')

    const payload = wrapper.emitted('submit')?.[0]?.[0]
    expect(payload).toMatchObject({
      measuredOn: getTodayIso(),
      weightKg: 60.5,
      heightCm: 165,
      systolic: 120,
      diastolic: 80,
      temperatureC: 36.5
    })
  })
})

describe('MedicationForm', () => {
  it('mengirim status aktif sesuai centang dan menolak tanggal selesai mendahului mulai', async () => {
    const wrapper = mount(MedicationForm, { props: { saving: false } })

    await wrapper.find('input[placeholder*="Paracetamol"]').setValue('Amoxicillin')
    const dateInputs = wrapper.findAll('input[type="date"]')
    await dateInputs[0]!.setValue('2026-11-10')
    await dateInputs[1]!.setValue('2026-11-01')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.text()).toContain('Tanggal selesai tidak boleh sebelum tanggal mulai.')

    await dateInputs[1]!.setValue('2026-11-20')
    const checkbox = wrapper.find('input[type="checkbox"]')
    await checkbox.setValue(false)
    await wrapper.find('form').trigger('submit')

    const payload = wrapper.emitted('submit')?.[0]?.[0]
    expect(payload).toMatchObject({
      name: 'Amoxicillin',
      startedOn: '2026-11-10',
      endedOn: '2026-11-20',
      isActive: false
    })
  })
})
