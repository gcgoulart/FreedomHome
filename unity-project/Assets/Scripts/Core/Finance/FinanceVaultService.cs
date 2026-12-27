using System;
using FreedomHome.Core.SaveSync;
using UnityEngine;

namespace FreedomHome.Core.Finance
{
    public sealed class FinanceVaultService
    {
        public const float FuelPricePerLiterBrl = 6.10f;
        public const float MaintenanceCostPerPointBrl = 4.50f;

        private readonly GameSaveData _save;

        public event Action OnFinanceChanged;
        public event Action<string> OnCelebrationEvent;
        public event Action<float> OnStormDayTriggered;

        public FinanceVaultService(GameSaveData save)
        {
            _save = save;
        }

        public FinanceSaveState Finance => _save.finance;
        public VehicleSaveState Vehicle => _save.vehicle;

        public float TotalGoalProgress01
        {
            get
            {
                float goalSum = Mathf.Max(1f, Finance.emergencyReserveGoal + Finance.motorhomeFundGoal);
                float currentSum = Mathf.Max(0f, Finance.emergencyReserveReal) + Mathf.Max(0f, Finance.motorhomeFundReal);
                return Mathf.Clamp01(currentSum / goalSum);
            }
        }

        public void DepositMotorhome(float amountBrl, string note = "Aporte fundo motorhome")
        {
            if (amountBrl <= 0f) return;
            Finance.motorhomeFundReal += amountBrl;
            Finance.roadCoins += amountBrl; // 1:1 realistic scale
            RecordTransaction("motorhome_deposit", amountBrl, note);
            CheckMilestones();
            GameSaveStore.Save(_save);
            OnFinanceChanged?.Invoke();
        }

        public void DepositEmergencyReserve(float amountBrl, string note = "Aporte reserva de emergência")
        {
            if (amountBrl <= 0f) return;
            Finance.emergencyReserveReal += amountBrl;
            Finance.workshopTokens += amountBrl; // 1:1 realistic scale
            RecordTransaction("emergency_deposit", amountBrl, note);
            CheckMilestones();
            GameSaveStore.Save(_save);
            OnFinanceChanged?.Invoke();
        }

        public void RecordInvestmentYield(float amountBrl, string note = "Rendimentos reais")
        {
            if (amountBrl <= 0f) return;
            Finance.totalYieldRecorded += amountBrl;
            Finance.motorhomeFundReal += amountBrl;
            // Yield celebration: 1:1 road coins + 15% autonomy bonus
            float bonusCoins = amountBrl * 1.15f;
            Finance.roadCoins += bonusCoins;
            Vehicle.solarBattery = Mathf.Min(100f, Vehicle.solarBattery + 15f);
            RecordTransaction("yield", amountBrl, note);
            CheckMilestones();
            GameSaveStore.Save(_save);
            OnCelebrationEvent?.Invoke($"Bonança de rendimentos! +R$ {bonusCoins:F0} em Moedas de Estrada e energia solar extra.");
            OnFinanceChanged?.Invoke();
        }

        public void WithdrawEmergencyReserve(float amountBrl, string note = "Imprevisto real (Dia de tempestade)")
        {
            if (amountBrl <= 0f) return;
            float previousReal = Mathf.Max(0.01f, Finance.emergencyReserveReal);
            float actualWithdraw = Mathf.Min(amountBrl, Finance.emergencyReserveReal);
            Finance.emergencyReserveReal = Mathf.Max(0f, Finance.emergencyReserveReal - actualWithdraw);

            // Proportional reduction of workshop tokens (as agreed), zero punitive damage to the van
            float ratio = Mathf.Clamp01(actualWithdraw / previousReal);
            Finance.workshopTokens = Mathf.Max(0f, Finance.workshopTokens * (1f - ratio));

            // Protective storm shelter keeps the van safe (never breaks down because of a withdrawal)
            Vehicle.mechanicsHealth = Mathf.Max(Vehicle.mechanicsHealth, 65f);

            RecordTransaction("emergency_withdraw", -actualWithdraw, note);
            GameSaveStore.Save(_save);
            OnStormDayTriggered?.Invoke(actualWithdraw);
            OnFinanceChanged?.Invoke();
        }

        public bool TryRefuelFull(out float litersAdded, out float costBrl)
        {
            litersAdded = 0f;
            costBrl = 0f;

            float missing = Mathf.Max(0f, Vehicle.fuelCapacityLiters - Vehicle.fuelLiters);
            if (missing < 0.5f) return false;

            float maxAffordableLiters = Finance.roadCoins / FuelPricePerLiterBrl;
            litersAdded = Mathf.Min(missing, maxAffordableLiters);
            if (litersAdded < 0.5f) return false;

            costBrl = litersAdded * FuelPricePerLiterBrl;
            Finance.roadCoins = Mathf.Max(0f, Finance.roadCoins - costBrl);
            Vehicle.fuelLiters = Mathf.Min(Vehicle.fuelCapacityLiters, Vehicle.fuelLiters + litersAdded);
            _save.activeTrip.pausedForLowFuel = false;

            RecordTransaction("spend_road", -costBrl, $"Abastecimento {litersAdded:F1}L");
            GameSaveStore.Save(_save);
            OnFinanceChanged?.Invoke();
            return true;
        }

        public bool TryPerformMaintenance(out float pointsRestored, out float costBrl)
        {
            pointsRestored = 0f;
            costBrl = 0f;

            float missing = Mathf.Max(0f, 100f - Vehicle.mechanicsHealth);
            if (missing < 1f) return false;

            float maxAffordablePoints = Finance.workshopTokens / MaintenanceCostPerPointBrl;
            pointsRestored = Mathf.Min(missing, maxAffordablePoints);
            if (pointsRestored < 1f) return false;

            costBrl = pointsRestored * MaintenanceCostPerPointBrl;
            Finance.workshopTokens = Mathf.Max(0f, Finance.workshopTokens - costBrl);
            Vehicle.mechanicsHealth = Mathf.Min(100f, Vehicle.mechanicsHealth + pointsRestored);

            RecordTransaction("spend_workshop", -costBrl, $"Revisão preventiva (+{pointsRestored:F0}%)");
            GameSaveStore.Save(_save);
            OnFinanceChanged?.Invoke();
            return true;
        }

        private void CheckMilestones()
        {
            int pct = Mathf.FloorToInt(TotalGoalProgress01 * 100f);
            int milestone = (pct / 5) * 5;
            if (milestone >= 5 && milestone > Finance.lastMilestonePercent)
            {
                Finance.lastMilestonePercent = milestone;
                OnCelebrationEvent?.Invoke($"Marco real atingido: {milestone}% das suas metas! Sua jornada avança.");
            }
        }

        private void RecordTransaction(string kind, float amount, string note)
        {
            Finance.transactions.Add(new FinanceTransaction
            {
                utcIso = DateTime.UtcNow.ToString("O"),
                kind = kind,
                amountBrl = amount,
                note = note
            });
            if (Finance.transactions.Count > 120)
            {
                Finance.transactions.RemoveAt(0);
            }
        }
    }
}
