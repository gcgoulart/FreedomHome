using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace FreedomHome.Core.SaveSync
{
    [Serializable]
    public struct GeoPoint
    {
        public double latitude;
        public double longitude;

        public GeoPoint(double lat, double lon)
        {
            latitude = lat;
            longitude = lon;
        }
    }

    [Serializable]
    public sealed class FinanceTransaction
    {
        public string utcIso;
        public string kind; // "motorhome_deposit", "emergency_deposit", "yield", "emergency_withdraw", "spend_road", "spend_workshop"
        public float amountBrl;
        public string note;
    }

    [Serializable]
    public sealed class FinanceSaveState
    {
        public float emergencyReserveReal = 0f;
        public float emergencyReserveGoal = 20000f;
        public float motorhomeFundReal = 0f;
        public float motorhomeFundGoal = 120000f;

        // 1:1 realistic in-game wallets
        public float roadCoins = 250f;       // Starter tank/trip welcome allowance
        public float workshopTokens = 150f;  // Starter preventive check allowance
        public float totalYieldRecorded = 0f;
        public int lastMilestonePercent = 0;

        public List<FinanceTransaction> transactions = new List<FinanceTransaction>();
    }

    [Serializable]
    public sealed class VehicleSaveState
    {
        public float fuelLiters = 55f;
        public float fuelCapacityLiters = 90f; // Fiat Ducato tank
        public float mechanicsHealth = 88f;    // 0 - 100
        public float solarBattery = 82f;       // 0 - 100
        public float waterLevel = 78f;         // 0 - 100
        public float hungerComfort = 85f;      // Soft routine
        public float restComfort = 85f;        // Soft routine
        public double totalKmDriven = 0.0;
    }

    [Serializable]
    public sealed class ActiveTripSaveState
    {
        public bool isTraveling = false;
        public bool pausedForLowFuel = false;
        public string originCityId = "";
        public string originCityName = "";
        public string destinationCityId = "";
        public string destinationCityName = "";
        public long departureUtcTicks = 0;
        public double totalDurationSeconds = 0.0;
        public double totalDistanceMeters = 0.0;
        public double distanceConsumedMeters = 0.0;
        public double headingDegrees = 0.0;
        public List<GeoPoint> waypoints = new List<GeoPoint>();
    }

    [Serializable]
    public sealed class GameSaveData
    {
        public int schemaVersion = 1;
        public bool hasChosenStartCity = false;
        public string currentStateCode = "SP";
        public string currentCityId = "sao-paulo";
        public string currentCityName = "São Paulo";
        public double currentLatitude = -23.561140;   // Av. Paulista (pista livre em frente ao MASP)
        public double currentLongitude = -46.655640;
        public double currentHeight = 815.0;
        public string lastSavedUtcIso = "";

        public FinanceSaveState finance = new FinanceSaveState();
        public VehicleSaveState vehicle = new VehicleSaveState();
        public ActiveTripSaveState activeTrip = new ActiveTripSaveState();
        public List<string> visitedCityIds = new List<string>();
    }

    public interface ICloudSyncProvider
    {
        string ProviderName { get; }
        bool IsConfigured { get; }
        void QueueBackupUpload(string jsonPayload);
    }

    public sealed class GoogleDriveSyncStub : ICloudSyncProvider
    {
        public string ProviderName => "Google Drive";
        public bool IsConfigured => false;

        public void QueueBackupUpload(string jsonPayload)
        {
            // Wired to Google Drive AppData OAuth once Google Cloud OAuth Client ID is provided.
        }
    }

    public static class GameSaveStore
    {
        private static readonly string SaveFileName = "freedomhome_save.json";
        public static ICloudSyncProvider CloudSync { get; set; } = new GoogleDriveSyncStub();

        public static string SavePath => Path.Combine(Application.persistentDataPath, SaveFileName);

        public static GameSaveData LoadOrCreate()
        {
            try
            {
                if (File.Exists(SavePath))
                {
                    string json = File.ReadAllText(SavePath);
                    var data = JsonUtility.FromJson<GameSaveData>(json);
                    if (data != null)
                    {
                        data.finance ??= new FinanceSaveState();
                        data.vehicle ??= new VehicleSaveState();
                        data.activeTrip ??= new ActiveTripSaveState();
                        data.visitedCityIds ??= new List<string>();
                        return data;
                    }
                }
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[GameSaveStore] Failed loading save, starting fresh: {ex.Message}");
            }

            var fresh = new GameSaveData();
            Save(fresh);
            return fresh;
        }

        public static void Save(GameSaveData data)
        {
            if (data == null) return;
            try
            {
                data.lastSavedUtcIso = DateTime.UtcNow.ToString("O");
                string json = JsonUtility.ToJson(data, true);
                File.WriteAllText(SavePath, json);
                if (CloudSync != null && CloudSync.IsConfigured)
                {
                    CloudSync.QueueBackupUpload(json);
                }
            }
            catch (Exception ex)
            {
                Debug.LogError($"[GameSaveStore] Failed saving data: {ex.Message}");
            }
        }

        public static string ExportBackupJson(GameSaveData data) => JsonUtility.ToJson(data, true);
    }
}
