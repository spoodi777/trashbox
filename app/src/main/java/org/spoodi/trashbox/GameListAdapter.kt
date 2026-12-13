package org.spoodi.trashbox

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.recyclerview.widget.RecyclerView

class GameListAdapter(
    private val items: List<Any>,
    private val onItemClick: (GameItem) -> Unit,
    private val onItemLongClick: (GameItem) -> Unit = {}
) : RecyclerView.Adapter<RecyclerView.ViewHolder>() {

    companion object {
        private const val TYPE_HEADER = 0
        private const val TYPE_GAME = 1
    }

    override fun getItemViewType(position: Int): Int {
        return when (items[position]) {
            is String -> TYPE_HEADER
            is GameItem -> TYPE_GAME
            else -> TYPE_GAME
        }
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RecyclerView.ViewHolder {
        return when (viewType) {
            TYPE_HEADER -> {
                val view = LayoutInflater.from(parent.context)
                    .inflate(R.layout.item_header, parent, false)
                HeaderViewHolder(view)
            }
            else -> {
                val view = LayoutInflater.from(parent.context)
                    .inflate(R.layout.item_game, parent, false)
                GameViewHolder(view, onItemClick, onItemLongClick)
            }
        }
    }

    override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
        when (holder) {
            is HeaderViewHolder -> {
                val title = items[position] as String
                holder.title.text = title
            }
            is GameViewHolder -> {
                val game = items[position] as GameItem
                holder.bind(game)
            }
        }
    }

    override fun getItemCount() = items.size

    class HeaderViewHolder(itemView: View) : RecyclerView.ViewHolder(itemView) {
        val title: TextView = itemView.findViewById(R.id.headerTitle)
    }

    class GameViewHolder(
        itemView: View,
        private val onItemClick: (GameItem) -> Unit,
        private val onItemLongClick: (GameItem) -> Unit
    ) : RecyclerView.ViewHolder(itemView) {
        private val name: TextView = itemView.findViewById(R.id.gameName)
        private val stateIcon: TextView = itemView.findViewById(R.id.gameStateIcon)

        fun bind(game: GameItem) {
            name.text = game.displayName
            if (game.state == State.NEW) {
                stateIcon.visibility = View.VISIBLE
                stateIcon.text = "🎁"
            } else {
                stateIcon.visibility = View.GONE
            }
            when (game.category) {
                Category.TRASHBOX -> itemView.setBackgroundColor(0xFF222222.toInt())
                Category.NINTENDOBOX -> itemView.setBackgroundColor(0xFF1A2A1A.toInt())
                Category.GBA -> itemView.setBackgroundColor(0xFF1A1A2E.toInt())
            }
            itemView.setOnClickListener { onItemClick(game) }
            itemView.setOnLongClickListener {
                onItemLongClick(game)
                true
            }
        }
    }
}
