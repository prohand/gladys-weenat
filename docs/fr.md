# Weenat

Les stations agro-météo [Weenat](https://weenat.com) dans Gladys : température, humidité, pluie, vent, point de rosée, rayonnement, humectation des feuilles et température du sol de vos parcelles, avec alertes gel, pluie et station hors ligne.

L'intégration lit le cloud Weenat (le service en ligne de l'application Weenat). Les stations n'ont pas d'accès local : elles envoient leurs mesures à Weenat par le réseau mobile.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Weenat** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Dans l'onglet **Configuration** de l'intégration :

- **E-mail** et **Mot de passe** : ceux de votre compte Weenat (ceux de l'application ou de [app.weenat.com](https://app.weenat.com)). Le mot de passe reste dans Gladys et n'est jamais écrit dans les logs.
- **Intervalle de rafraîchissement** : fréquence de lecture de Weenat, 900 secondes (15 minutes) par défaut. Les stations envoient leurs mesures toutes les 15 à 60 minutes : lire plus souvent n'apporte rien.
- **Seuil d'alerte gel** : l'alerte gel démarre quand la température d'une parcelle descend à cette valeur (0 °C par défaut) et s'arrête un demi-degré au-dessus.
- **Hors ligne après** : une station sans nouvelle mesure depuis ce nombre d'heures (6 par défaut) est signalée hors ligne.

Enregistrez : l'intégration se connecte et affiche son état. Le bouton **Tester la connexion** indique le nombre de parcelles trouvées, ou la raison d'un échec (identifiants refusés, Weenat injoignable).

## Appareils

Chaque **parcelle** de votre compte Weenat devient un appareil « Weenat _nom de la parcelle_ » dans l'onglet **Découverte**. Ajoutez celles qui vous intéressent. Une parcelle sans capteur n'est pas proposée.

Un appareil n'a que les mesures que ses capteurs envoient vraiment :

| Mesure                           | Code Weenat | Unité   |
| -------------------------------- | ----------- | ------- |
| Température                      | `T`         | °C      |
| Humidité                         | `U`         | %       |
| Pluie de la dernière heure       | `RR`        | mm      |
| Pluie des dernières 24 heures    | `RR`        | mm      |
| Vitesse du vent                  | `FF`        | km/h    |
| Rafale de vent                   | `FXY`       | km/h    |
| Point de rosée                   | `T_DEW`     | °C      |
| Température humide               | `T_WET`     | °C      |
| Température du sol               | `T_SOIL`    | °C      |
| Rayonnement solaire              | `SSI`       | W/m²    |
| Durée d'humectation des feuilles | `LW_D`      | minutes |

Les noms des mesures sont en anglais : renommez-les dans Gladys si vous le souhaitez, l'intégration ne les écrase pas. Si vous ajoutez un capteur sur une parcelle, relancez une recherche dans **Découverte** et cliquez sur **Mettre à jour**.

## Scènes et tableaux de bord

### Déclencheurs

Chacun peut être limité à une parcelle :

- **Nouvelle mesure Weenat** : une parcelle a reçu une nouvelle mesure. Variables : parcelle, température, humidité, pluie de la dernière heure et des 24 heures, vent, heure de la mesure.
- **Alerte gel** : la température est descendue au seuil de gel (**Début**), ou est remontée un demi-degré au-dessus (**Fin**). Variables : parcelle, alerte, température, seuil.
- **Début ou fin de pluie** : de la pluie est tombée dans la dernière heure après une heure sèche (**Début**), ou la pluie s'est arrêtée (**Fin**). Variables : parcelle, état, pluie de la dernière heure.
- **Station hors ligne ou de retour** : pas de mesure depuis le délai configuré (**Hors ligne**), ou les mesures sont revenues (**En ligne**). Variables : parcelle, état, heure de la dernière mesure.

Chaque événement n'est émis qu'une fois par changement : une alerte gel qui dure ne se répète pas, et un redémarrage de l'intégration en plein gel ne relance pas l'alerte.

### Actions

- **Rafraîchir Weenat** : lit tout de suite les dernières mesures de toutes les parcelles. Résultats : nombre de parcelles lues, nombre de parcelles avec une nouvelle mesure. Les déclencheurs révélés par cette lecture sont émis au rafraîchissement suivant, pour qu'une scène ne puisse pas tourner en boucle.
- **Lire les mesures d'une parcelle** : met la température, l'humidité, la pluie (1 h et 24 h), le vent, l'heure de la mesure et l'état de la station à disposition des actions suivantes (pour un message, une condition…).

### Widget

Le widget **Parcelle Weenat** affiche, pour la parcelle choisie (ou la première du compte) : température, humidité, pluie sur 24 heures et vent, la courbe de température des dernières 24 heures, l'âge de la dernière mesure, l'état de la station et de l'alerte gel, et un bouton **Rafraîchir**.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-weenat/issues).
