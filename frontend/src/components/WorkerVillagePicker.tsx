import { useApp } from '../context'

export function WorkerVillagePicker() {
  const {
    workers,
    villages,
    selectedWorkerId,
    selectedVillageId,
    setSelectedWorkerId,
    setSelectedVillageId,
  } = useApp()

  function onWorkerChange(id: number) {
    setSelectedWorkerId(id)
    const worker = workers.find((w) => w.id === id)
    if (worker?.assigned_village) setSelectedVillageId(worker.assigned_village.id)
  }

  return (
    <div className="picker">
      <label className="picker-field">
        <span className="picker-label">ASHA worker</span>
        <select
          value={selectedWorkerId ?? ''}
          onChange={(e) => onWorkerChange(Number(e.target.value))}
        >
          {workers.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} ({w.worker_id})
            </option>
          ))}
        </select>
      </label>
      <label className="picker-field">
        <span className="picker-label">Village</span>
        <select
          value={selectedVillageId ?? ''}
          onChange={(e) => setSelectedVillageId(Number(e.target.value))}
        >
          {villages.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} — {v.district}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
