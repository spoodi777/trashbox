package org.spoodi.trashbox

enum class Category {
    TRASHBOX,
    NINTENDOBOX,
    GBA
}

enum class State {
    NEW,
    PLAYED
}

data class GameItem(
    val displayName: String,
    val fileName: String,
    val category: Category = Category.TRASHBOX,
    var state: State = State.NEW
)
