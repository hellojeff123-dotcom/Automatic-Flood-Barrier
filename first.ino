#include <Stepper.h>

// 28BYJ-48 stepper motor (2048 steps per full revolution)
const int stepsPerRevolution = 2048;
Stepper myStepper(stepsPerRevolution, 8, 10, 9, 11);

// Confirmed working pins
const int waterPin = A1;
const int buttonPin = 2;
const int buzzerPin = 4;
const int greenLed = 5;
const int yellowLed = 6;
const int redLed = 7;

const int floodThreshold = 180;
const float openFraction = 0.75;
const int rearmJump = 80;

// Rotation distance: 1 full rotation
const int slideDistance = 1848;

const int closeDirection = 1;  // swapped (was -1)
const unsigned long overrideTime = 30000;
const unsigned long floodConfirmDelay = 1000;
const unsigned long dryConfirmDelay = 1000;

bool isBarrierClosed = false;
bool manualOverride = false;
bool manualLockClosed = false;
bool sensorArmed = true;

int dropletLevel = 0;
int peakLevel = 0;

unsigned long overrideStartTime = 0;
unsigned long floodStartTime = 0;
bool countingFloodTime = false;

unsigned long dryStartTime = 0;
bool countingDryTime = false;

int getSmoothWaterLevel() {
  long total = 0;

  for (int i = 0; i < 5; i++) {
    total += analogRead(waterPin);
    delay(5);
  }

  return total / 5;
}

void setup() {
  myStepper.setSpeed(15);  // Reduced speed for better load handling

  pinMode(buttonPin, INPUT_PULLUP);
  pinMode(greenLed, OUTPUT);
  pinMode(yellowLed, OUTPUT);
  pinMode(redLed, OUTPUT);
  pinMode(buzzerPin, OUTPUT);

  digitalWrite(greenLed, HIGH);
  Serial.begin(9600);
}

void loop() {
  int waterLevel = getSmoothWaterLevel();
  bool buttonPressed = (digitalRead(buttonPin) == LOW);

  if (isBarrierClosed && waterLevel > peakLevel) {
    peakLevel = waterLevel;
  }

  int openLevel = (int)(peakLevel * openFraction);

  if (!sensorArmed &&
      (waterLevel < floodThreshold ||
       waterLevel >= dropletLevel + rearmJump)) {
    sensorArmed = true;
  }

  Serial.print("Water Level: ");
  Serial.print(waterLevel);
  Serial.print("  Open at <= ");
  Serial.println(openLevel);

  // 1. Manual Button: toggles open/closed
  if (buttonPressed) {
    countingDryTime = false;
    countingFloodTime = false;

    if (isBarrierClosed) {
      manualLockClosed = false;
      manualOverride = true;
      overrideStartTime = millis();
      peakLevel = 0;
      openBarrier();
    } else {
      manualLockClosed = true;
      manualOverride = false;
      closeBarrier();
    }

    delay(300);
    while (digitalRead(buttonPin) == LOW) { }
    delay(50);
  }

  // 2. Auto-Expire Manual Override after 30 seconds
  if (manualOverride &&
      (millis() - overrideStartTime >= overrideTime)) {
    manualOverride = false;
    digitalWrite(yellowLed, LOW);
  }

  // 3. AUTOMATIC CLOSE
  if (waterLevel >= floodThreshold &&
      !isBarrierClosed &&
      !manualOverride &&
      sensorArmed) {

    countingDryTime = false;

    if (!countingFloodTime) {
      floodStartTime = millis();
      countingFloodTime = true;
    } else if (millis() - floodStartTime >= floodConfirmDelay) {
      countingFloodTime = false;
      manualLockClosed = false;
      peakLevel = waterLevel;
      closeBarrier();
    }

  } else {
    countingFloodTime = false;
  }

  // 4. AUTOMATIC OPEN
  if (isBarrierClosed &&
      !manualLockClosed &&
      waterLevel <= openLevel) {

    if (!countingDryTime) {
      dryStartTime = millis();
      countingDryTime = true;
    } else if (millis() - dryStartTime >= dryConfirmDelay) {
      countingDryTime = false;
      manualOverride = false;
      dropletLevel = waterLevel;
      sensorArmed = (waterLevel < floodThreshold);
      peakLevel = 0;
      openBarrier();
    }

  } else {
    countingDryTime = false;
  }

  delay(80);
}

void closeBarrier() {
  digitalWrite(greenLed, LOW);
  digitalWrite(yellowLed, HIGH);

  for (int i = 0; i < 5; i++) {
    tone(buzzerPin, 1200);
    delay(200);
    noTone(buzzerPin);
    delay(150);
  }

  myStepper.step(closeDirection * slideDistance);
  isBarrierClosed = true;

  digitalWrite(yellowLed, LOW);
  digitalWrite(redLed, HIGH);

  turnOffMotorCoils();
}

void openBarrier() {
  digitalWrite(redLed, LOW);
  digitalWrite(yellowLed, HIGH);

  myStepper.step(-closeDirection * slideDistance);
  isBarrierClosed = false;

  digitalWrite(yellowLed, LOW);
  digitalWrite(greenLed, HIGH);

  turnOffMotorCoils();
}

void turnOffMotorCoils() {
  digitalWrite(8, LOW);
  digitalWrite(9, LOW);
  digitalWrite(10, LOW);
  digitalWrite(11, LOW);
}